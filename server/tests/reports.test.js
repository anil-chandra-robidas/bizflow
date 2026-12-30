import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { closePool, query } from '../src/config/db.js';

const PASSWORD = process.env.DEMO_USER_PASSWORD || 'BizFlow@2026';
const today = new Date().toISOString().slice(0, 10);
let server;
let baseUrl;
const cleanup = { companyIds: [], userIds: [] };

async function apiRequest(path, { method = 'GET', token, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${path}`, { method, headers: requestHeaders });
  const contentType = response.headers.get('content-type') || '';
  return {
    status: response.status,
    headers: response.headers,
    body: contentType.includes('application/json') ? await response.json() : await response.text(),
  };
}

async function createTenant(suffix, permissions) {
  const company = (await query(
    `INSERT INTO companies (name, slug, currency_code, is_active)
     VALUES ($1, $2, 'USD', TRUE) RETURNING id, name`,
    [`Report Test ${suffix}`, `report-test-${suffix}`],
  )).rows[0];
  cleanup.companyIds.push(Number(company.id));
  const role = (await query(
    `INSERT INTO roles (company_id, name, slug, is_system)
     VALUES ($1, 'Report Test Role', $2, FALSE) RETURNING id`,
    [company.id, `report-test-${suffix}`],
  )).rows[0];
  if (permissions.length) {
    await query(
      `INSERT INTO role_permissions (role_id, permission_id)
       SELECT $1, id FROM permissions WHERE code = ANY($2::text[])`,
      [role.id, permissions],
    );
  }
  const email = `reports.${suffix}@bizflow-test.local`;
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const user = (await query(
    `INSERT INTO users (full_name, email, password_hash, status)
     VALUES ($1, $2, $3, 'active') RETURNING id`,
    [`Reports User ${suffix}`, email, passwordHash],
  )).rows[0];
  cleanup.userIds.push(Number(user.id));
  await query(
    `INSERT INTO company_memberships (user_id, company_id, role_id, status)
     VALUES ($1, $2, $3, 'active')`,
    [user.id, company.id, role.id],
  );
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const payload = await response.json();
  assert.equal(response.status, 200);
  return { company, user, token: payload.data.token };
}

async function seedReportData(tenant, suffix) {
  const companyId = tenant.company.id;
  const userId = tenant.user.id;
  const category = (await query(
    `INSERT INTO categories (company_id, name, code)
     VALUES ($1, $2, $3) RETURNING id`,
    [companyId, `Report category ${suffix}`, `RPT-${suffix}`],
  )).rows[0];
  const product = (await query(
    `INSERT INTO products
       (company_id, category_id, sku, name, stock_quantity, min_stock_level, purchase_price, selling_price)
     VALUES ($1, $2, $3, $4, 3, 3, 10, 20) RETURNING id`,
    [companyId, category.id, `RPT-SKU-${suffix}`, `Report product ${suffix}`],
  )).rows[0];
  const customer = (await query(
    `INSERT INTO customers (company_id, name, email)
     VALUES ($1, $2, $3) RETURNING id`,
    [companyId, `Report customer ${suffix}`, `customer-${suffix}@bizflow-test.local`],
  )).rows[0];
  const supplier = (await query(
    `INSERT INTO suppliers (company_id, company_name)
     VALUES ($1, $2) RETURNING id`,
    [companyId, `Report supplier ${suffix}`],
  )).rows[0];
  const sale = (await query(
    `INSERT INTO sales
       (company_id, customer_id, created_by, invoice_number, sale_date, subtotal, grand_total,
        paid_amount, payment_status, order_status)
     VALUES ($1, $2, $3, $4, $5, 100, 100, 25, 'partial', 'completed') RETURNING id`,
    [companyId, customer.id, userId, `RPT-INV-${suffix}`, today],
  )).rows[0];
  await query(
    `INSERT INTO sale_items
       (company_id, sale_id, product_id, product_name, sku, quantity, unit_price, line_total)
     VALUES ($1, $2, $3, $4, $5, 2, 50, 100)`,
    [companyId, sale.id, product.id, `Report product ${suffix}`, `RPT-SKU-${suffix}`],
  );
  const salePayment = (await query(
    `INSERT INTO payments
       (company_id, payment_number, payment_type, sale_id, amount, payment_method, payment_date, status, recorded_by)
     VALUES ($1, $2, 'sale_receipt', $3, 25, 'cash', $5::date, 'completed', $4) RETURNING id`,
    [companyId, `RPT-PAY-${suffix}`, sale.id, userId, today],
  )).rows[0];
  await query(
    `INSERT INTO payments
       (company_id, payment_number, payment_type, sale_id, amount, payment_method, payment_date, status, recorded_by)
     VALUES ($1, $2, 'sale_refund', $3, 3, 'cash', $5::date, 'completed', $4)`,
    [companyId, `RPT-REFUND-${suffix}`, sale.id, userId, today],
  );
  await query(
    `INSERT INTO income
       (company_id, income_number, category, title, source_name, sale_id, payment_id,
        amount, income_date, payment_method, status, recorded_by)
     VALUES ($1, $2, 'Sales Revenue', 'Mirrored sale receipt', $3, $4, $5, 25, $6, 'cash', 'received', $7)`,
    [companyId, `RPT-IN-${suffix}`, `Report customer ${suffix}`, sale.id, salePayment.id, today, userId],
  );
  await query(
    `INSERT INTO income
       (company_id, income_number, category, title, amount, income_date, payment_method, status, recorded_by)
     VALUES ($1, $2, 'Other', '=HYPERLINK("https://example.invalid")', 8, $3, 'card', 'pending', $4)`,
    [companyId, `RPT-PENDING-IN-${suffix}`, today, userId],
  );
  const purchase = (await query(
    `INSERT INTO purchases
       (company_id, supplier_id, created_by, po_number, order_date, subtotal, grand_total,
        paid_amount, payment_status, purchase_status)
     VALUES ($1, $2, $3, $4, $5, 50, 50, 10, 'partial', 'received') RETURNING id`,
    [companyId, supplier.id, userId, `RPT-PO-${suffix}`, today],
  )).rows[0];
  await query(
    `INSERT INTO purchase_items
       (company_id, purchase_id, product_id, product_name, sku, quantity, received_quantity, unit_cost, line_total)
     VALUES ($1, $2, $3, $4, $5, 5, 5, 10, 50)`,
    [companyId, purchase.id, product.id, `Report product ${suffix}`, `RPT-SKU-${suffix}`],
  );
  const purchasePayment = (await query(
    `INSERT INTO payments
       (company_id, payment_number, payment_type, purchase_id, amount, payment_method, payment_date, status, recorded_by)
     VALUES ($1, $2, 'purchase_payout', $3, 10, 'bank_transfer', $5::date, 'completed', $4) RETURNING id`,
    [companyId, `RPT-PAYOUT-${suffix}`, purchase.id, userId, today],
  )).rows[0];
  await query(
    `INSERT INTO expenses
       (company_id, expense_number, category, title, vendor_name, supplier_id, payment_id,
        amount, expense_date, payment_method, status, recorded_by)
     VALUES ($1, $2, 'Inventory Purchase', 'Mirrored supplier payout', $3, $4, $5,
             10, $6, 'bank_transfer', 'paid', $7)`,
    [companyId, `RPT-EXP-${suffix}`, `Report supplier ${suffix}`, supplier.id, purchasePayment.id, today, userId],
  );
  await query(
    `INSERT INTO expenses
       (company_id, expense_number, category, title, amount, expense_date, status, recorded_by)
     VALUES ($1, $2, 'Office', 'Pending expense', 5, $3, 'pending', $4)`,
    [companyId, `RPT-PENDING-EXP-${suffix}`, today, userId],
  );
  await query(
    `INSERT INTO inventory_transactions
       (company_id, product_id, created_by, transaction_type, quantity_change,
        quantity_before, quantity_after, reference_type, reference_code, created_at)
     VALUES ($1, $2, $3, 'opening_stock', 4, 0, 4, 'opening_balance', 'RPT-OPEN', $4::date),
            ($1, $2, $3, 'adjustment_out', -1, 4, 3, 'manual_adjustment', 'RPT-ADJ', $4::date)`,
    [companyId, product.id, userId, today],
  );
  return { categoryId: Number(category.id), productId: Number(product.id), customerId: Number(customer.id) };
}

describe('BizFlow ERP - Phase 11 Reports & Analytics', () => {
  let tenantA;
  let tenantB;
  let noRead;
  let emptyTenant;
  let idsA;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    const stamp = Date.now();
    tenantA = await createTenant(`a-${stamp}`, ['reports:read', 'reports:export']);
    tenantB = await createTenant(`b-${stamp}`, ['reports:read', 'reports:export']);
    noRead = await createTenant(`denied-${stamp}`, []);
    emptyTenant = await createTenant(`empty-${stamp}`, ['reports:read', 'reports:export']);
    idsA = await seedReportData(tenantA, `a-${stamp}`);
    await seedReportData(tenantB, `b-${stamp}`);
  });

  after(async () => {
    if (cleanup.companyIds.length) {
      const ids = cleanup.companyIds;
      await query('DELETE FROM activity_logs WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM inventory_transactions WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM sale_items WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM purchase_items WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM income WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM expenses WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM payments WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM sales WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM purchases WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM customers WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM suppliers WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM products WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM categories WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM company_memberships WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM roles WHERE company_id = ANY($1::bigint[])', [ids]);
      await query('DELETE FROM companies WHERE id = ANY($1::bigint[])', [ids]);
    }
    if (cleanup.userIds.length) {
      await query('DELETE FROM users WHERE id = ANY($1::bigint[])', [cleanup.userIds]);
    }
    if (server) await new Promise((resolve) => server.close(resolve));
    await closePool();
  });

  it('returns tenant-scoped overview and sales aggregates without double-counting mirrored income', async () => {
    const overview = await apiRequest('/api/reports/overview?range=all', { token: tenantA.token });
    assert.equal(overview.status, 200);
    assert.equal(overview.body.data.summary.salesOrderCount, 1);
    assert.equal(overview.body.data.summary.grossSales, 100);
    assert.equal(overview.body.data.summary.receivedIncome, 25);

    const sales = await apiRequest(`/api/reports/sales?range=custom&startDate=${today}&endDate=${today}`, {
      token: tenantA.token,
    });
    assert.equal(sales.status, 200);
    assert.equal(sales.body.data.summary.receivedPayments, 25);
    assert.equal(sales.body.data.summary.refunds, 3);
    assert.equal(sales.body.data.summary.grossSales, 100);
    assert.equal(sales.body.data.summary.currentOutstanding, 75);
    assert.equal(sales.body.data.rows.length, 1);
  });

  it('filters reports by dates, entity text, status, category, movement type, and paginates', async () => {
    const sales = await apiRequest(`/api/reports/sales?range=custom&startDate=${today}&endDate=${today}&customer=Report%20customer&product=RPT-SKU&page=1&limit=1`, {
      token: tenantA.token,
    });
    assert.equal(sales.status, 200);
    assert.equal(sales.body.data.pagination.total, 1);

    const inventory = await apiRequest(
      `/api/reports/inventory?range=custom&startDate=${today}&endDate=${today}&categoryId=${idsA.categoryId}&movementType=adjustment_out`,
      { token: tenantA.token },
    );
    assert.equal(inventory.status, 200);
    assert.equal(inventory.body.data.summary.currentQuantity, 3);
    assert.equal(inventory.body.data.summary.stockOutQuantity, 1);
    assert.equal(inventory.body.data.rows.length, 1);

    const invalid = await apiRequest('/api/reports/sales?range=custom&startDate=2026-02-31&endDate=2026-03-01', {
      token: tenantA.token,
    });
    assert.equal(invalid.status, 400);
    const invalidRange = await apiRequest(`/api/reports/sales?range=custom&startDate=${today}&endDate=2020-01-01`, {
      token: tenantA.token,
    });
    assert.equal(invalidRange.status, 400);
    const invalidMovement = await apiRequest('/api/reports/inventory?range=all&movementType=not-a-movement', {
      token: tenantA.token,
    });
    assert.equal(invalidMovement.status, 400);
    const invalidLimit = await apiRequest('/api/reports/sales?range=all&limit=101', { token: tenantA.token });
    assert.equal(invalidLimit.status, 400);
  });

  it('reports current purchase/customer balances and separates paid from pending finance entries', async () => {
    const purchases = await apiRequest(`/api/reports/purchases?range=all&supplier=Report%20supplier&product=Report%20product`, {
      token: tenantA.token,
    });
    assert.equal(purchases.status, 200);
    assert.equal(purchases.body.data.summary.purchaseAmount, 50);
    assert.equal(purchases.body.data.summary.currentPaidAmount, 10);
    assert.equal(purchases.body.data.summary.currentOutstanding, 40);

    const customers = await apiRequest(`/api/reports/customers?range=custom&startDate=${today}&endDate=${today}&customer=Report%20customer`, {
      token: tenantA.token,
    });
    assert.equal(customers.status, 200);
    assert.equal(customers.body.data.summary.grossSales, 100);
    assert.equal(customers.body.data.summary.receivedPayments, 25);
    assert.equal(customers.body.data.rows[0].currentOutstanding, 75);

    const finance = await apiRequest(`/api/reports/finance?range=all&entryStatus=pending`, {
      token: tenantA.token,
    });
    assert.equal(finance.status, 200);
    assert.equal(finance.body.data.summary.receivedIncome, 0);
    assert.equal(finance.body.data.summary.pendingIncome, 8);
    assert.equal(finance.body.data.summary.paidExpenses, 0);
    assert.equal(finance.body.data.summary.pendingExpenses, 5);
    const allFinance = await apiRequest('/api/reports/finance?range=all', { token: tenantA.token });
    assert.equal(allFinance.body.data.summary.receivedIncome, 25);
    assert.equal(allFinance.body.data.summary.paidExpenses, 10);
    assert.equal(allFinance.body.data.summary.recordedNetMovement, 15);
  });

  it('protects CSV formula values and export permission, and denies unauthorized reports', async () => {
    const csv = await apiRequest(`/api/reports/finance/export?range=all`, { token: tenantA.token });
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.match(csv.body, /'=HYPERLINK/);
    assert.match(csv.body, /Finance Activity Report/);
    const exportTitles = {
      sales: 'Sales Report',
      purchases: 'Purchase Report',
      inventory: 'Inventory Report',
      customers: 'Customer Activity Report',
    };
    for (const [type, title] of Object.entries(exportTitles)) {
      const exported = await apiRequest(`/api/reports/${type}/export?range=all`, { token: tenantA.token });
      assert.equal(exported.status, 200, `${type} CSV export should succeed`);
      assert.match(exported.body, new RegExp(title, 'i'));
    }
    const filterOptions = await apiRequest('/api/reports/filters', { token: tenantA.token });
    assert.equal(filterOptions.status, 200);
    assert.ok(filterOptions.body.data.categories.length > 0);

    const readOnly = await createTenant(`readonly-${Date.now()}`, ['reports:read']);
    cleanup.companyIds.push(Number(readOnly.company.id));
    cleanup.userIds.push(Number(readOnly.user.id));
    const deniedExport = await apiRequest('/api/reports/finance/export?range=all', { token: readOnly.token });
    assert.equal(deniedExport.status, 403);
    const deniedRead = await apiRequest('/api/reports/overview?range=all', { token: noRead.token });
    assert.equal(deniedRead.status, 403);

    const invalidPage = await apiRequest('/api/reports/sales?range=all&page=0', { token: tenantA.token });
    assert.equal(invalidPage.status, 400);
  });

  it('returns consistent empty reports for a tenant with no business records', async () => {
    const overview = await apiRequest('/api/reports/overview?range=all', { token: emptyTenant.token });
    const reportTypes = ['sales', 'purchases', 'inventory', 'customers', 'finance'];
    assert.equal(overview.status, 200);
    assert.equal(overview.body.data.summary.salesOrderCount, 0);
    assert.equal(overview.body.data.summary.currentInventoryQuantity, 0);
    for (const type of reportTypes) {
      const report = await apiRequest(`/api/reports/${type}?range=all`, { token: emptyTenant.token });
      assert.equal(report.status, 200, `${type} report should handle empty data`);
      assert.equal(report.body.data.rows.length, 0);
      assert.equal(report.body.data.pagination.total, 0);
    }
  });

  it('does not expose another company in report results or accept tenant overrides', async () => {
    const reportA = await apiRequest('/api/reports/sales?range=all', { token: tenantA.token });
    const reportB = await apiRequest('/api/reports/sales?range=all', { token: tenantB.token });
    assert.equal(reportA.body.data.summary.grossSales, 100);
    assert.equal(reportB.body.data.summary.grossSales, 100);
    assert.notEqual(reportA.body.data.rows[0].customerName, reportB.body.data.rows[0].customerName);

    const override = await apiRequest(`/api/reports/sales?range=all&companyId=${tenantB.company.id}`, {
      token: tenantA.token,
    });
    assert.equal(override.status, 403);
  });
});
