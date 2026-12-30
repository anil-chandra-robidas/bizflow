import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { closePool, query } from '../src/config/db.js';

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'BizFlow@2026';
let server;
let baseUrl;
const cleanup = { companyIds: [], userIds: [] };

async function apiRequest(path, { method = 'GET', token, body, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json() };
}

async function provisionCompany(suffix, permissions) {
  const company = (await query(
    `INSERT INTO companies (name,slug,currency_code,is_active)
     VALUES ($1,$2,'USD',TRUE) RETURNING id,name,slug`,
    [`Finance Test ${suffix}`, `finance-test-${suffix}`],
  )).rows[0];
  cleanup.companyIds.push(Number(company.id));
  const role = (await query(
    `INSERT INTO roles (company_id,name,slug,is_system)
     VALUES ($1,'Finance Test Role','finance-test',FALSE) RETURNING id`,
    [company.id],
  )).rows[0];
  await query(
    `INSERT INTO role_permissions (role_id,permission_id)
     SELECT $1,id FROM permissions WHERE code = ANY($2::text[])`,
    [role.id, permissions],
  );
  const email = `finance.${suffix}@bizflow-test.local`;
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const user = (await query(
    `INSERT INTO users (full_name,email,password_hash,status)
     VALUES ($1,$2,$3,'active') RETURNING id`,
    [`Finance User ${suffix}`, email, passwordHash],
  )).rows[0];
  cleanup.userIds.push(Number(user.id));
  await query(
    `INSERT INTO company_memberships (user_id,company_id,role_id,status)
     VALUES ($1,$2,$3,'active')`,
    [user.id, company.id, role.id],
  );
  const login = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password: DEMO_PASSWORD },
  });
  assert.equal(login.status, 200);
  return { company, user, token: login.body.data.token };
}

describe('BizFlow ERP - Phase 10: Finance Management', () => {
  let tenantA;
  let tenantB;
  let readOnly;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    const stamp = Date.now();
    tenantA = await provisionCompany(`a-${stamp}`, ['finance:read', 'finance:create']);
    tenantB = await provisionCompany(`b-${stamp}`, ['finance:read', 'finance:create']);
    readOnly = await provisionCompany(`readonly-${stamp}`, ['finance:read']);
  });

  after(async () => {
    if (cleanup.companyIds.length) {
      await query(`DELETE FROM financial_write_events WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM activity_logs WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM income WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM expenses WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM company_memberships WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM roles WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM companies WHERE id = ANY($1::bigint[])`, [cleanup.companyIds]);
    }
    if (cleanup.userIds.length) {
      await query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [cleanup.userIds]);
    }
    if (server) await new Promise((resolve) => server.close(resolve));
    await closePool();
  });

  it('creates manual income and expense records atomically with audit logs', async () => {
    const income = await apiRequest('/api/finance/income', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': `finance-income-${Date.now()}` },
      body: {
        category: 'Consulting',
        title: 'Finance integration income',
        sourceName: 'Test source',
        amount: 125.50,
        incomeDate: '2026-12-15',
        paymentMethod: 'bank_transfer',
        referenceNumber: 'FIN-IN-001',
        status: 'received',
        notes: 'Test manual income',
      },
    });
    assert.equal(income.status, 201);
    assert.equal(income.body.data.sourceType, 'manual');
    assert.equal(income.body.data.amount, 125.5);

    const expense = await apiRequest('/api/finance/expenses', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': `finance-expense-${Date.now()}` },
      body: {
        category: 'Office',
        title: 'Finance integration expense',
        vendorName: 'Test vendor',
        amount: 40.25,
        expenseDate: '2026-12-15',
        paymentMethod: 'card',
        referenceNumber: 'FIN-EX-001',
        status: 'paid',
        notes: 'Test manual expense',
      },
    });
    assert.equal(expense.status, 201);
    assert.equal(expense.body.data.sourceType, 'manual');
    assert.equal(expense.body.data.amount, 40.25);

    const auditCount = (await query(
      `SELECT COUNT(*)::int AS count
       FROM activity_logs
       WHERE company_id=$1
         AND action IN ('finance.income_created','finance.expense_created')`,
      [tenantA.company.id],
    )).rows[0].count;
    assert.equal(auditCount, 2);
  });

  it('isolates tenant data and enforces Finance RBAC', async () => {
    const crossIncome = await apiRequest('/api/finance/income', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': 'finance-cross-company-key' },
      body: { companyId: tenantB.company.id, category: 'Tenant', title: 'Cross company attempt', amount: 10, paymentMethod: 'cash', status: 'received' },
    });
    assert.equal(crossIncome.status, 403);

    const tenantBList = await apiRequest('/api/finance/income', { token: tenantB.token });
    assert.equal(tenantBList.status, 200);
    assert.equal(tenantBList.body.data.income.length, 0);

    const forbidden = await apiRequest('/api/finance/income', {
      method: 'POST',
      token: readOnly.token,
      headers: { 'Idempotency-Key': 'finance-rbac-key' },
      body: { category: 'RBAC', title: 'Forbidden', amount: 10, paymentMethod: 'cash', status: 'received' },
    });
    assert.equal(forbidden.status, 403);
  });

  it('rejects source-managed reserved categories and leaves no audit row', async () => {
    const incomeBefore = (await query('SELECT COUNT(*)::int AS count FROM income WHERE company_id=$1', [tenantA.company.id])).rows[0].count;
    const auditBefore = (await query('SELECT COUNT(*)::int AS count FROM activity_logs WHERE company_id=$1', [tenantA.company.id])).rows[0].count;
    const result = await apiRequest('/api/finance/income', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': 'finance-reserved-income-key' },
      body: { category: 'Sales Revenue', title: 'Reserved category', amount: 10, paymentMethod: 'cash', status: 'received' },
    });
    assert.equal(result.status, 409);
    const incomeAfter = (await query('SELECT COUNT(*)::int AS count FROM income WHERE company_id=$1', [tenantA.company.id])).rows[0].count;
    const auditAfter = (await query('SELECT COUNT(*)::int AS count FROM activity_logs WHERE company_id=$1', [tenantA.company.id])).rows[0].count;
    assert.equal(incomeAfter, incomeBefore);
    assert.equal(auditAfter, auditBefore);
  });

  it('returns accurate overview totals without double-counting source payment rows', async () => {
    const income = await apiRequest('/api/finance/income', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': `finance-overview-income-${Date.now()}` },
      body: { category: 'Services', title: 'MTD income', amount: 300, paymentMethod: 'cash', status: 'received', incomeDate: new Date().toISOString().slice(0, 10) },
    });
    assert.equal(income.status, 201);
    const expense = await apiRequest('/api/finance/expenses', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': `finance-overview-expense-${Date.now()}` },
      body: { category: 'Operations', title: 'MTD expense', amount: 75, paymentMethod: 'card', status: 'paid', expenseDate: new Date().toISOString().slice(0, 10) },
    });
    assert.equal(expense.status, 201);
    const overview = await apiRequest('/api/finance/overview', { token: tenantA.token });
    assert.equal(overview.status, 200);
    assert.equal(overview.body.data.incomeMtd >= 425.5, true);
    assert.equal(overview.body.data.expenseMtd >= 115.25, true);
    assert.equal(overview.body.data.recordedNetMovement, overview.body.data.incomeMtd - overview.body.data.expenseMtd);
  });

  it('supports pagination, search, filters, and detail lookups', async () => {
    const list = await apiRequest('/api/finance/income?search=integration&status=received&page=1&limit=10', { token: tenantA.token });
    assert.equal(list.status, 200);
    assert.equal(Array.isArray(list.body.data.income), true);
    assert.equal(list.body.data.pagination.limit, 10);

    const created = await apiRequest('/api/finance/expenses', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': `finance-filter-expense-${Date.now()}` },
      body: { category: 'Utilities', title: 'Filterable expense', amount: 20, paymentMethod: 'online', status: 'paid' },
    });
    assert.equal(created.status, 201);
    const detail = await apiRequest(`/api/finance/expenses/${created.body.data.id}`, { token: tenantA.token });
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.sourceType, 'manual');
  });

  it('requires a key and replays matching manual income exactly', async () => {
    const missing = await apiRequest('/api/finance/income', {
      method: 'POST',
      token: tenantA.token,
      body: { category: 'Replay', title: 'Missing key', amount: 15, paymentMethod: 'cash', status: 'received' },
    });
    assert.equal(missing.status, 400);

    const before = (await query(
      `SELECT COUNT(*)::int AS count FROM income WHERE company_id=$1`,
      [tenantA.company.id],
    )).rows[0].count;
    const body = { category: 'Replay', title: 'Replay-safe income', amount: 15, paymentMethod: 'cash', status: 'received' };
    const first = await apiRequest('/api/finance/income', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': 'finance-replay-key-1' },
      body,
    });
    assert.equal(first.status, 201);
    const replay = await apiRequest('/api/finance/income', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': 'finance-replay-key-1' },
      body,
    });
    assert.equal(replay.status, 201);
    assert.deepEqual(replay.body, first.body);
    const mismatch = await apiRequest('/api/finance/income', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': 'finance-replay-key-1' },
      body: { ...body, amount: 16 },
    });
    assert.equal(mismatch.status, 409);
    const after = (await query(
      `SELECT COUNT(*)::int AS count FROM income WHERE company_id=$1`,
      [tenantA.company.id],
    )).rows[0].count;
    assert.equal(after, before + 1);
  });
});
