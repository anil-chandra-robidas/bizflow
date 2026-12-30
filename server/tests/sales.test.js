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

async function provisionCompany(suffix, permissions = ['sales:read', 'sales:create', 'sales:update', 'sales:delete']) {
  const companyResult = await query(
    `INSERT INTO companies (name, slug, currency_code, is_active)
     VALUES ($1,$2,'USD',TRUE) RETURNING id,name,slug`,
    [`Phase7 Test ${suffix}`, `phase7-test-${suffix}`],
  );
  const company = companyResult.rows[0];
  cleanup.companyIds.push(Number(company.id));

  const roleResult = await query(
    `INSERT INTO roles (company_id, name, slug, is_system)
     VALUES ($1,'Sales Test Role','sales-test',FALSE) RETURNING id`,
    [company.id],
  );
  const roleId = roleResult.rows[0].id;
  await query(
    `INSERT INTO role_permissions (role_id, permission_id)
     SELECT $1,id FROM permissions WHERE code = ANY($2::text[])`,
    [roleId, permissions],
  );

  const email = `phase7.${suffix}@bizflow-test.local`;
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const userResult = await query(
    `INSERT INTO users (full_name,email,password_hash,status)
     VALUES ($1,$2,$3,'active') RETURNING id`,
    [`Phase7 User ${suffix}`, email, passwordHash],
  );
  const userId = userResult.rows[0].id;
  cleanup.userIds.push(Number(userId));
  await query(
    `INSERT INTO company_memberships (user_id,company_id,role_id,status)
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

async function createCustomer(companyId, name, email) {
  const result = await query(
    `INSERT INTO customers (company_id,name,email,payment_terms,status)
     VALUES ($1,$2,$3,'net_30','active') RETURNING id,name,email`,
    [companyId, name, email],
  );
  return result.rows[0];
}

async function createProduct(companyId, createdBy, suffix, stock = 100) {
  const result = await query(
    `INSERT INTO products (
       company_id,sku,name,unit,purchase_price,selling_price,
       stock_quantity,min_stock_level,status
     ) VALUES ($1,$2,$3,'pcs',25.00,40.00,$4,5,'active')
     RETURNING id,sku,name,selling_price,stock_quantity`,
    [companyId, `P7-${suffix}`, `Phase7 Product ${suffix}`, stock],
  );
  await query(
    `INSERT INTO inventory_transactions (
       company_id,product_id,created_by,transaction_type,
       quantity_change,quantity_before,quantity_after,reference_type,
       reference_code,notes
     ) VALUES ($1,$2,$3,'opening_stock',$4,0,$4,'opening_balance','OPEN-P7','Test opening stock')`,
    [companyId, result.rows[0].id, createdBy, stock],
  );
  return result.rows[0];
}

describe('BizFlow ERP - Phase 7: Sales Management & POS', () => {
  let tenantA;
  let tenantB;
  let staff;
  let customerA;
  let customerB;
  let productA;
  let productB;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    const stamp = Date.now();
    tenantA = await provisionCompany(`a-${stamp}`);
    tenantB = await provisionCompany(`b-${stamp}`);
    staff = await provisionCompany(`staff-${stamp}`, ['sales:read']);
    customerA = await createCustomer(tenantA.company.id, 'Phase7 Customer A', `p7a-${stamp}@test.local`);
    customerB = await createCustomer(tenantB.company.id, 'Phase7 Customer B', `p7b-${stamp}@test.local`);
    productA = await createProduct(tenantA.company.id, tenantA.userId, `A-${stamp}`, 100);
    productB = await createProduct(tenantB.company.id, tenantB.userId, `B-${stamp}`, 100);
  });

  after(async () => {
    if (cleanup.companyIds.length) {
      await query(`DELETE FROM financial_write_events WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM activity_logs WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM income WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM payments WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM inventory_transactions WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM sale_items WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM sales WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM products WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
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
    assert.equal((await apiRequest('/api/sales')).status, 401);
    assert.equal((await apiRequest('/api/sales', {
      method: 'POST',
      token: tenantA.token,
      body: { companyId: tenantB.company.id, customerId: customerA.id, items: [{ productId: productA.id, quantity: 1 }] },
    })).status, 403);
  });

  it('creates an exact server-calculated partial sale and reconciles stock and ledger', async () => {
    const result = await apiRequest('/api/sales', {
      method: 'POST',
      token: tenantA.token,
      body: {
        customerId: customerA.id,
        items: [{ productId: productA.id, quantity: 2, discountAmount: 5 }],
        discountAmount: 10,
        taxRate: 10,
        paidAmount: 50,
        paymentMethod: 'card',
        paymentTerms: 'net_30',
        notes: 'Phase7 integration sale',
      },
    });
    assert.equal(result.status, 201);
    const sale = result.body.data.sale;
    assert.equal(sale.subtotal, 75);
    assert.equal(sale.discountAmount, 10);
    assert.equal(sale.taxAmount, 6.5);
    assert.equal(sale.grandTotal, 71.5);
    assert.equal(sale.paidAmount, 50);
    assert.equal(sale.paymentStatus, 'partial');

    const detail = await apiRequest(`/api/sales/${sale.id}`, { token: tenantA.token });
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.items[0].productName, productA.name);
    assert.equal(detail.body.data.items[0].unitPrice, 40);
    assert.equal(detail.body.data.items[0].lineTotal, 75);

    const product = await query(
      `SELECT stock_quantity FROM products WHERE id=$1 AND company_id=$2`,
      [productA.id, tenantA.company.id],
    );
    assert.equal(product.rows[0].stock_quantity, 98);

    const ledger = await query(
      `SELECT quantity_before,quantity_change,quantity_after
       FROM inventory_transactions
       WHERE company_id=$1 AND product_id=$2 AND reference_type='sale' AND reference_id=$3`,
      [tenantA.company.id, productA.id, sale.id],
    );
    assert.equal(ledger.rows.length, 1);
    assert.equal(ledger.rows[0].quantity_before, 100);
    assert.equal(ledger.rows[0].quantity_change, -2);
    assert.equal(ledger.rows[0].quantity_after, 98);
  });

  it('rejects cross-company customer and product ownership and insufficient-stock rollback', async () => {
    const crossCustomer = await apiRequest('/api/sales', {
      method: 'POST',
      token: tenantA.token,
      body: { customerId: customerB.id, items: [{ productId: productA.id, quantity: 1 }] },
    });
    assert.equal(crossCustomer.status, 404);

    const crossProduct = await apiRequest('/api/sales', {
      method: 'POST',
      token: tenantA.token,
      body: { customerId: customerA.id, items: [{ productId: productB.id, quantity: 1 }] },
    });
    assert.equal(crossProduct.status, 404);

    const insufficient = await apiRequest('/api/sales', {
      method: 'POST',
      token: tenantA.token,
      body: { customerId: customerA.id, items: [{ productId: productA.id, quantity: 101 }] },
    });
    assert.equal(insufficient.status, 409);
    const count = await query(
      `SELECT COUNT(*)::int AS count FROM sales WHERE company_id=$1`,
      [tenantA.company.id],
    );
    assert.equal(count.rows[0].count, 1);
  });

  it('records payments without overpayment, cancels once, and restores stock', async () => {
    const created = await apiRequest('/api/sales', {
      method: 'POST',
      token: tenantA.token,
      body: { customerId: customerA.id, items: [{ productId: productA.id, quantity: 3 }], paidAmount: 20 },
    });
    assert.equal(created.status, 201);
    const saleId = created.body.data.sale.id;

    const overpayment = await apiRequest(`/api/sales/${saleId}/payments`, {
      method: 'POST',
      token: tenantA.token,
      body: { amount: 999, paymentMethod: 'cash' },
    });
    assert.equal(overpayment.status, 409);

    const payment = await apiRequest(`/api/sales/${saleId}/payments`, {
      method: 'POST',
      token: tenantA.token,
      body: { amount: 100, paymentMethod: 'bank_transfer', referenceNumber: 'WIRE-P7' },
    });
    assert.equal(payment.status, 201);

    const cancelled = await apiRequest(`/api/sales/${saleId}/status`, {
      method: 'PATCH',
      token: tenantA.token,
      body: { orderStatus: 'cancelled' },
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.data.sale.orderStatus, 'cancelled');

    const secondCancel = await apiRequest(`/api/sales/${saleId}/status`, {
      method: 'PATCH',
      token: tenantA.token,
      body: { orderStatus: 'cancelled' },
    });
    assert.equal(secondCancel.status, 409);

    const stock = await query(
      `SELECT stock_quantity FROM products WHERE id=$1 AND company_id=$2`,
      [productA.id, tenantA.company.id],
    );
    assert.equal(stock.rows[0].stock_quantity, 98);
  });

  it('serializes concurrent sales and prevents overselling', async () => {
    const lockedProduct = await createProduct(tenantA.company.id, tenantA.userId, `LOCK-${Date.now()}`, 1);
    const payload = {
      customerId: customerA.id,
      items: [{ productId: lockedProduct.id, quantity: 1 }],
    };
    const [first, second] = await Promise.all([
      apiRequest('/api/sales', { method: 'POST', token: tenantA.token, body: payload }),
      apiRequest('/api/sales', { method: 'POST', token: tenantA.token, body: payload }),
    ]);
    assert.deepEqual(
      [first.status, second.status].sort(),
      [201, 409].sort(),
    );
    const stock = await query(
      `SELECT stock_quantity FROM products WHERE id=$1 AND company_id=$2`,
      [lockedProduct.id, tenantA.company.id],
    );
    assert.equal(stock.rows[0].stock_quantity, 0);
  });

  it('enforces RBAC and tenant-isolated reads', async () => {
    assert.equal((await apiRequest('/api/sales', { token: staff.token })).status, 200);
    assert.equal((await apiRequest('/api/sales', {
      method: 'POST',
      token: staff.token,
      body: { customerId: customerA.id, items: [{ productId: productA.id, quantity: 1 }] },
    })).status, 403);
    assert.equal((await apiRequest('/api/sales/999999', { token: tenantA.token })).status, 404);
  });

  it('replays matching sale creation exactly and rejects payload mismatch', async () => {
    const body = {
      customerId: customerA.id,
      items: [{ productId: productA.id, quantity: 1, discountAmount: 0 }],
      discountAmount: 0,
      taxRate: 0,
      paidAmount: 0,
      paymentMethod: 'cash',
      paymentTerms: 'due_on_receipt',
      notes: 'Replay sale',
      orderStatus: 'completed',
    };
    const before = (await query(
      'SELECT COUNT(*)::int AS count FROM sales WHERE company_id=$1',
      [tenantA.company.id],
    )).rows[0].count;
    const first = await apiRequest('/api/sales', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': 'sale-create-replay-key-1' },
      body,
    });
    assert.equal(first.status, 201);
    const replay = await apiRequest('/api/sales', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': 'sale-create-replay-key-1' },
      body,
    });
    assert.equal(replay.status, 201);
    assert.deepEqual(replay.body, first.body);
    const mismatch = await apiRequest('/api/sales', {
      method: 'POST',
      token: tenantA.token,
      headers: { 'Idempotency-Key': 'sale-create-replay-key-1' },
      body: { ...body, notes: 'Different payload' },
    });
    assert.equal(mismatch.status, 409);
    const after = (await query(
      'SELECT COUNT(*)::int AS count FROM sales WHERE company_id=$1',
      [tenantA.company.id],
    )).rows[0].count;
    assert.equal(after, before + 1);
  });
});
