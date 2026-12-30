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

async function provisionCompany(suffix) {
  const companyResult = await query(
    `INSERT INTO companies (name, slug, currency_code, is_active)
     VALUES ($1, $2, 'USD', TRUE)
     RETURNING id, name, slug`,
    [`Phase6 Test ${suffix}`, `phase6-test-${suffix}`],
  );
  const company = companyResult.rows[0];
  cleanup.companyIds.push(Number(company.id));

  const roleResult = await query(
    `INSERT INTO roles (company_id, name, slug, is_system)
     VALUES ($1, 'Admin', 'admin', TRUE)
     RETURNING id`,
    [company.id],
  );
  const roleId = roleResult.rows[0].id;
  await query(
    `INSERT INTO role_permissions (role_id, permission_id)
     SELECT $1, id FROM permissions
     WHERE code IN (
       'customers:read','customers:create','customers:update','customers:delete'
     )`,
    [roleId],
  );

  const email = `phase6.${suffix}@bizflow-test.local`;
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const userResult = await query(
    `INSERT INTO users (full_name, email, password_hash, status)
     VALUES ($1, $2, $3, 'active')
     RETURNING id`,
    [`Phase6 Admin ${suffix}`, email, passwordHash],
  );
  const userId = userResult.rows[0].id;
  cleanup.userIds.push(Number(userId));
  await query(
    `INSERT INTO company_memberships (user_id, company_id, role_id, status)
     VALUES ($1,$2,$3,'active')`,
    [userId, company.id, roleId],
  );

  const login = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password: DEMO_PASSWORD },
  });
  assert.equal(login.status, 200);
  return { company, userId, token: login.body.data.token };
}

describe('BizFlow ERP — Phase 6: Customer Management', () => {
  let tenantA;
  let tenantB;
  let createdCustomerA;
  let createdCustomerB;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
    const stamp = Date.now();
    tenantA = await provisionCompany(`a-${stamp}`);
    tenantB = await provisionCompany(`b-${stamp}`);
  });

  after(async () => {
    if (cleanup.companyIds.length) {
      await query(`DELETE FROM activity_logs WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM payments WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM sales WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM customers WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM company_memberships WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM roles WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM companies WHERE id = ANY($1::bigint[])`, [cleanup.companyIds]);
    }
    if (cleanup.userIds.length) {
      await query(`DELETE FROM company_memberships WHERE user_id = ANY($1::bigint[])`, [cleanup.userIds]);
      await query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [cleanup.userIds]);
    }
    if (server) await new Promise((resolve) => server.close(resolve));
    await closePool();
  });

  it('rejects unauthenticated and tenant override requests', async () => {
    const unauth = await apiRequest('/api/customers');
    assert.equal(unauth.status, 401);

    const override = await apiRequest('/api/customers', {
      method: 'POST',
      token: tenantA.token,
      body: {
        companyId: tenantB.company.id,
        name: 'Override',
        paymentTerms: 'net_30',
        status: 'active',
      },
    });
    assert.equal(override.status, 403);

    const headerOverride = await apiRequest('/api/customers', {
      token: tenantA.token,
      headers: { 'x-company-id': String(tenantB.company.id) },
    });
    assert.equal(headerOverride.status, 403);
  });

  it('creates, validates, prevents same-company active duplicate email, and allows cross-company reuse', async () => {
    const invalid = await apiRequest('/api/customers', {
      method: 'POST',
      token: tenantA.token,
      body: { name: '', email: 'bad', paymentTerms: 'unsupported', status: 'unknown' },
    });
    assert.equal(invalid.status, 400);

    const createA = await apiRequest('/api/customers', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: 'Acme Alpha',
        contactPerson: 'Alice',
        email: 'billing@acme.test',
        phone: '+1 555 100',
        billingAddress: '1 Billing Way',
        shippingAddress: '1 Shipping Way',
        taxNumber: 'TX-100',
        paymentTerms: 'net_30',
        creditLimit: 5000,
        status: 'active',
        notes: 'Tenant A',
      },
    });
    assert.equal(createA.status, 201);
    createdCustomerA = createA.body.data.customer;

    const duplicate = await apiRequest('/api/customers', {
      method: 'POST',
      token: tenantA.token,
      body: { name: 'Different Name', email: 'BILLING@ACME.TEST', paymentTerms: 'net_15', status: 'active' },
    });
    assert.equal(duplicate.status, 409);

    const createB = await apiRequest('/api/customers', {
      method: 'POST',
      token: tenantB.token,
      body: {
        name: 'Acme Beta',
        email: 'billing@acme.test',
        paymentTerms: 'due_on_receipt',
        status: 'active',
        creditLimit: 100,
      },
    });
    assert.equal(createB.status, 201);
    createdCustomerB = createB.body.data.customer;
  });

  it('updates and soft-deletes with tenant isolation and active record conventions', async () => {
    const crossRead = await apiRequest(`/api/customers/${createdCustomerB.id}`, { token: tenantA.token });
    assert.equal(crossRead.status, 404);

    const crossUpdate = await apiRequest(`/api/customers/${createdCustomerB.id}`, {
      method: 'PUT',
      token: tenantA.token,
      body: { name: 'Hijack', paymentTerms: 'net_30', status: 'active' },
    });
    assert.equal(crossUpdate.status, 404);

    const update = await apiRequest(`/api/customers/${createdCustomerA.id}`, {
      method: 'PUT',
      token: tenantA.token,
      body: {
        name: 'Acme Alpha Updated',
        contactPerson: 'Alice Two',
        email: 'billing@acme.test',
        phone: '+1 555 200',
        billingAddress: 'Updated Billing',
        shippingAddress: 'Updated Shipping',
        taxNumber: 'TX-200',
        paymentTerms: 'net_15',
        creditLimit: 7500,
        status: 'active',
        notes: 'Updated',
      },
    });
    assert.equal(update.status, 200);
    assert.equal(update.body.data.customer.name, 'Acme Alpha Updated');

    const sameEmailUpdate = await apiRequest(`/api/customers/${createdCustomerA.id}`, {
      method: 'PUT',
      token: tenantA.token,
      body: {
        name: 'Acme Alpha Updated',
        email: 'billing@acme.test',
        paymentTerms: 'net_15',
        status: 'active',
      },
    });
    assert.equal(sameEmailUpdate.status, 200);

    const archive = await apiRequest(`/api/customers/${createdCustomerA.id}`, {
      method: 'DELETE',
      token: tenantA.token,
    });
    assert.equal(archive.status, 200);
    assert.equal(archive.body.data.customer.status, 'inactive');

    const archivedRead = await apiRequest(`/api/customers/${createdCustomerA.id}`, { token: tenantA.token });
    assert.equal(archivedRead.status, 404);
  });

  it('calculates tenant-scoped balances and excludes cancelled/refunded sales', async () => {
    const reusable = await apiRequest('/api/customers', {
      method: 'POST',
      token: tenantA.token,
      body: { name: 'Balance Fixture', email: 'balance-a@test.local', paymentTerms: 'net_30', status: 'active' },
    });
    assert.equal(reusable.status, 201);
    const customer = reusable.body.data.customer;

    await query(
      `INSERT INTO sales (
         company_id, customer_id, created_by, invoice_number, sale_date,
         payment_terms, subtotal, discount_amount, tax_rate, tax_amount,
         grand_total, paid_amount, payment_status, order_status
       ) VALUES
         ($1,$2,$3,'INV-P6-PAID','2026-01-01','net_30',100,0,0,0,100,100,'paid','completed'),
         ($1,$2,$3,'INV-P6-PARTIAL','2026-01-02','net_30',200,0,0,0,200,80,'partial','completed'),
         ($1,$2,$3,'INV-P6-CANCEL','2026-01-03','net_30',300,0,0,0,300,300,'paid','cancelled'),
         ($1,$2,$3,'INV-P6-REFUND','2026-01-04','net_30',400,0,0,0,400,400,'refunded','completed')`,
      [tenantA.company.id, customer.id, tenantA.userId],
    );

    await query(
      `INSERT INTO sales (
         company_id, customer_id, created_by, invoice_number, sale_date,
         payment_terms, subtotal, discount_amount, tax_rate, tax_amount,
         grand_total, paid_amount, payment_status, order_status
       ) VALUES ($1,$2,$3,'INV-P6-CROSS',CURRENT_DATE,'net_30',999,0,0,0,999,0,'pending','completed')`,
      [tenantB.company.id, createdCustomerB.id, tenantB.userId],
    );

    const detail = await apiRequest(`/api/customers/${customer.id}`, { token: tenantA.token });
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.orderCount, 2);
    assert.equal(detail.body.data.totalSpent, 300);
    assert.equal(detail.body.data.outstandingBalance, 120);
    assert.equal(detail.body.data.recentSales.length, 4);

    const list = await apiRequest(
      '/api/customers?search=Balance&status=active&sortBy=outstandingBalance&sortOrder=desc&limit=10',
      { token: tenantA.token },
    );
    assert.equal(list.status, 200);
    assert.equal(list.body.data.customers[0].orderCount, 2);
    assert.equal(list.body.data.customers[0].totalSpent, 300);
    assert.equal(list.body.data.customers[0].outstandingBalance, 120);
  });

  it('returns RBAC and activity-log guarantees for customer mutations', async () => {
    const deniedDelete = await apiRequest(`/api/customers/${createdCustomerB.id}`, {
      method: 'DELETE',
      token: tenantA.token,
    });
    assert.equal(deniedDelete.status, 404);

    const create = await apiRequest('/api/customers', {
      method: 'POST',
      token: tenantA.token,
      body: { name: 'Audit Fixture', paymentTerms: 'net_30', status: 'active' },
    });
    assert.equal(create.status, 201);
    const auditCustomerId = create.body.data.customer.id;
    const logs = await query(
      `SELECT action, entity_type, entity_id
       FROM activity_logs
       WHERE company_id = $1
         AND entity_type = 'customer'
         AND entity_id = $2
         AND action = 'customer.created'`,
      [tenantA.company.id, auditCustomerId],
    );
    assert.equal(logs.rows.length, 1);
  });
});
