import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { closePool, query } from '../src/config/db.js';

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'BizFlow@2026';

let server;
let baseUrl;

const cleanupIds = {
  companyIds: [],
  userIds: [],
};

async function apiRequest(path, { method = 'GET', token, body, headers = {}, parseAs = 'json' } = {}) {
  const reqHeaders = { ...headers };
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = parseAs === 'text' ? await response.text() : await response.json();
  return { status: response.status, body: payload, headers: response.headers };
}

async function loginSingleCompany(email, password = DEMO_PASSWORD) {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.requiresCompanySelection, false);
  return res.body.data;
}

async function loginAndSelectCompany(email, companySlug, password = DEMO_PASSWORD) {
  const loginRes = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.body.data.requiresCompanySelection, true);

  const target = loginRes.body.data.companies.find((c) => c.slug === companySlug);
  assert.ok(target, `Expected company ${companySlug} in selection list`);

  const selectRes = await apiRequest('/api/auth/select-company', {
    method: 'POST',
    body: {
      selectionToken: loginRes.body.data.selectionToken,
      companyId: target.companyId,
    },
  });
  assert.equal(selectRes.status, 200);
  return selectRes.body.data;
}

async function provisionIsolatedTestCompany(suffix) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const compRes = await query(
    `INSERT INTO companies (name, slug, currency_code, is_active)
     VALUES ($1, $2, 'USD', TRUE)
     RETURNING id, slug, name`,
    [`Phase5 Test Co ${suffix}`, `phase5-test-${suffix}`],
  );
  const company = compRes.rows[0];
  cleanupIds.companyIds.push(Number(company.id));

  const roleRes = await query(
    `INSERT INTO roles (company_id, name, slug, is_system)
     VALUES ($1, 'Super Admin', 'super_admin', TRUE)
     RETURNING id`,
    [company.id],
  );
  const roleId = roleRes.rows[0].id;

  await query(
    `INSERT INTO role_permissions (role_id, permission_id)
     SELECT $1, id FROM permissions`,
    [roleId],
  );

  const email = `phase5.${suffix}@bizflow-test.local`;
  const userRes = await query(
    `INSERT INTO users (full_name, email, password_hash, status)
     VALUES ($1, $2, $3, 'active')
     RETURNING id, email`,
    [`Phase5 Admin ${suffix}`, email, passwordHash],
  );
  const user = userRes.rows[0];
  cleanupIds.userIds.push(Number(user.id));

  await query(
    `INSERT INTO company_memberships (user_id, company_id, role_id, status)
     VALUES ($1, $2, $3, 'active')`,
    [user.id, company.id, roleId],
  );

  const session = await loginSingleCompany(email);
  return { company, user, email, token: session.token };
}

describe('BizFlow ERP — Phase 5: Products, Categories & Inventory Integration', () => {
  let tenantA;
  let tenantB;
  let seededAdmin;
  let seededManager;
  let seededStaff;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    const stamp = Date.now();
    tenantA = await provisionIsolatedTestCompany(`a-${stamp}`);
    tenantB = await provisionIsolatedTestCompany(`b-${stamp}`);

    // Seeded demo users for RBAC tests against BizFlow Enterprise
    seededAdmin = await loginSingleCompany('sarah.jenkins@bizflow-demo.local');
    seededManager = await loginSingleCompany('elena.rostova@bizflow-demo.local');
    seededStaff = await loginSingleCompany('david.kim@bizflow-demo.local');
  });

  after(async () => {
    if (cleanupIds.companyIds.length > 0) {
      await query(`DELETE FROM activity_logs WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM inventory_transactions WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM products WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM categories WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM company_memberships WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM roles WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM companies WHERE id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
    }

    if (cleanupIds.userIds.length > 0) {
      await query(`DELETE FROM company_memberships WHERE user_id = ANY($1::bigint[])`, [
        cleanupIds.userIds,
      ]);
      await query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [cleanupIds.userIds]);
    }

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closePool();
  });

  it('13. Rejects all unauthenticated requests to categories, products, and inventory with 401', async () => {
    const endpoints = [
      { method: 'GET', path: '/api/categories' },
      { method: 'POST', path: '/api/categories' },
      { method: 'GET', path: '/api/products' },
      { method: 'POST', path: '/api/products' },
      { method: 'GET', path: '/api/inventory' },
      { method: 'GET', path: '/api/inventory/transactions' },
      { method: 'GET', path: '/api/inventory/reconciliation' },
      { method: 'POST', path: '/api/inventory/adjustments' },
    ];

    for (const ep of endpoints) {
      const res = await apiRequest(ep.path, { method: ep.method });
      assert.equal(res.status, 401, `Expected 401 for ${ep.method} ${ep.path}`);
    }
  });

  it('4. Creates, edits, lists with productCount, validates, and protects referenced categories', async () => {
    // Validation failure on empty name/code
    const invalidRes = await apiRequest('/api/categories', {
      method: 'POST',
      token: tenantA.token,
      body: { name: '   ', code: 'BAD CODE!' },
    });
    assert.equal(invalidRes.status, 400);

    // Create category 1
    const createRes = await apiRequest('/api/categories', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: 'Office Electronics',
        code: 'cat-elc',
        description: 'Monitors, scanners, and printers',
        status: 'active',
      },
    });
    assert.equal(createRes.status, 201);
    const cat = createRes.body.data.category;
    assert.equal(cat.name, 'Office Electronics');
    assert.equal(cat.code, 'CAT-ELC');
    assert.equal(cat.productCount, 0);
    assert.equal(cat.status, 'active');

    // Duplicate category name/code rejected within same company
    const dupCodeRes = await apiRequest('/api/categories', {
      method: 'POST',
      token: tenantA.token,
      body: { name: 'Different Name', code: 'CAT-ELC' },
    });
    assert.equal(dupCodeRes.status, 409);

    const dupNameRes = await apiRequest('/api/categories', {
      method: 'POST',
      token: tenantA.token,
      body: { name: 'office electronics', code: 'CAT-NEW' },
    });
    assert.equal(dupNameRes.status, 409);

    // Edit category
    const editRes = await apiRequest(`/api/categories/${cat.id}`, {
      method: 'PUT',
      token: tenantA.token,
      body: {
        name: 'Office Electronics Pro',
        code: 'CAT-ELC-PRO',
        description: 'Updated description',
        status: 'inactive',
      },
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.category.name, 'Office Electronics Pro');
    assert.equal(editRes.body.data.category.code, 'CAT-ELC-PRO');
    assert.equal(editRes.body.data.category.status, 'inactive');

    // Reactivate for product tests
    const reactivateRes = await apiRequest(`/api/categories/${cat.id}`, {
      method: 'PUT',
      token: tenantA.token,
      body: {
        name: 'Office Electronics Pro',
        code: 'CAT-ELC-PRO',
        description: 'Active again',
        status: 'active',
      },
    });
    assert.equal(reactivateRes.status, 200);

    // Create a second disposable category and verify soft-delete when unreferenced
    const tempCatRes = await apiRequest('/api/categories', {
      method: 'POST',
      token: tenantA.token,
      body: { name: 'Temp Category', code: 'CAT-TMP' },
    });
    assert.equal(tempCatRes.status, 201);
    const tempCatId = tempCatRes.body.data.category.id;

    const delTempRes = await apiRequest(`/api/categories/${tempCatId}`, {
      method: 'DELETE',
      token: tenantA.token,
    });
    assert.equal(delTempRes.status, 200);

    // Search & filter list
    const listRes = await apiRequest('/api/categories?search=ELC-PRO&status=active', {
      token: tenantA.token,
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.categories.length, 1);
    assert.equal(listRes.body.data.categories[0].id, cat.id);
  });

  it('1, 2, 5. Creates products with opening_stock ledger, validates inputs, prevents duplicate SKU, and blocks direct stock edits', async () => {
    const catList = await apiRequest('/api/categories', { token: tenantA.token });
    const categoryId = catList.body.data.categories[0].id;

    // Validation: negative price, negative stock, missing name
    const invalidProd = await apiRequest('/api/products', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: '',
        sku: 'BAD SKU',
        purchasePrice: -10,
        sellingPrice: -5,
        stockQuantity: -2,
      },
    });
    assert.equal(invalidProd.status, 400);

    // Create Product 1 with initial stock = 20 -> must create opening_stock transaction
    const prod1Res = await apiRequest('/api/products', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: 'Wireless Barcode Scanner',
        sku: 'sku-scn-101',
        categoryId,
        description: '2D handheld scanner',
        unit: 'pcs',
        purchasePrice: 45.5,
        sellingPrice: 89.99,
        stockQuantity: 20,
        minStockLevel: 8,
        warehouseLocation: 'Main Warehouse',
      },
    });
    assert.equal(prod1Res.status, 201);
    const prod1 = prod1Res.body.data.product;
    assert.equal(prod1.sku, 'SKU-SCN-101');
    assert.equal(prod1.stockQuantity, 20);
    assert.equal(prod1.stockStatus, 'in_stock');
    assert.equal(prod1.categoryId, categoryId);

    // Verify category productCount updated to 1 and category deletion is now blocked (409)
    const catDetail = await apiRequest(`/api/categories/${categoryId}`, { token: tenantA.token });
    assert.equal(catDetail.status, 200);
    assert.equal(catDetail.body.data.category.productCount, 1);

    const blockedCatDelete = await apiRequest(`/api/categories/${categoryId}`, {
      method: 'DELETE',
      token: tenantA.token,
    });
    assert.equal(blockedCatDelete.status, 409);

    // Verify opening_stock transaction was recorded
    const detailsRes = await apiRequest(`/api/products/${prod1.id}`, { token: tenantA.token });
    assert.equal(detailsRes.status, 200);
    assert.equal(detailsRes.body.data.recentMovements.length, 1);
    assert.equal(detailsRes.body.data.recentMovements[0].transactionType, 'opening_stock');
    assert.equal(detailsRes.body.data.recentMovements[0].quantityChange, 20);
    assert.equal(detailsRes.body.data.recentMovements[0].quantityBefore, 0);
    assert.equal(detailsRes.body.data.recentMovements[0].quantityAfter, 20);

    // 5. Duplicate SKU prevention (case-insensitive) in same company
    const dupSkuRes = await apiRequest('/api/products', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: 'Duplicate Scanner',
        sku: 'SKU-SCN-101',
        purchasePrice: 10,
        sellingPrice: 20,
        stockQuantity: 0,
      },
    });
    assert.equal(dupSkuRes.status, 409);

    // 2. Product editing: block direct stockQuantity mutation
    const directStockEdit = await apiRequest(`/api/products/${prod1.id}`, {
      method: 'PUT',
      token: tenantA.token,
      body: {
        name: 'Wireless Barcode Scanner Pro',
        sku: 'SKU-SCN-101',
        categoryId,
        purchasePrice: 48,
        sellingPrice: 95,
        stockQuantity: 99,
        minStockLevel: 10,
      },
    });
    assert.equal(directStockEdit.status, 400);
    assert.match(directStockEdit.body.message, /Direct stock quantity edits are not permitted/i);

    // Also block snake_case stock_quantity mutation
    const snakeStockEdit = await apiRequest(`/api/products/${prod1.id}`, {
      method: 'PUT',
      token: tenantA.token,
      body: {
        name: 'Wireless Barcode Scanner Pro',
        sku: 'SKU-SCN-101',
        categoryId,
        purchasePrice: 48,
        sellingPrice: 95,
        stock_quantity: 99,
        minStockLevel: 10,
      },
    });
    assert.equal(snakeStockEdit.status, 400);

    // Valid edit without changing stockQuantity
    const validEdit = await apiRequest(`/api/products/${prod1.id}`, {
      method: 'PUT',
      token: tenantA.token,
      body: {
        name: 'Wireless Barcode Scanner Pro',
        sku: 'SKU-SCN-101',
        categoryId,
        purchasePrice: 48,
        sellingPrice: 95,
        minStockLevel: 10,
        status: 'active',
      },
    });
    assert.equal(validEdit.status, 200);
    assert.equal(validEdit.body.data.product.name, 'Wireless Barcode Scanner Pro');
    assert.equal(validEdit.body.data.product.sellingPrice, 95);
    assert.equal(validEdit.body.data.product.stockQuantity, 20);
  });

  it('3. Supports product search, category/status/stock filtering, sorting, pagination, and CSV export', async () => {
    const catRes = await apiRequest('/api/categories', { token: tenantA.token });
    const catId = catRes.body.data.categories[0].id;

    // Add 2 more products: one low_stock, one out_of_stock + inactive
    await apiRequest('/api/products', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: 'Thermal Label Roll',
        sku: 'SKU-LBL-202',
        categoryId: null,
        purchasePrice: 8,
        sellingPrice: 18,
        stockQuantity: 4,
        minStockLevel: 10,
        status: 'active',
      },
    });

    await apiRequest('/api/products', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: 'Legacy Dot Matrix Printer',
        sku: 'SKU-PRT-999',
        categoryId: catId,
        purchasePrice: 100,
        sellingPrice: 150,
        stockQuantity: 0,
        minStockLevel: 5,
        status: 'inactive',
      },
    });

    // Search by SKU
    const searchSku = await apiRequest('/api/products?search=LBL-202', { token: tenantA.token });
    assert.equal(searchSku.status, 200);
    assert.equal(searchSku.body.data.products.length, 1);
    assert.equal(searchSku.body.data.products[0].sku, 'SKU-LBL-202');

    // Filter by stockStatus=low_stock
    const lowStock = await apiRequest('/api/products?stockStatus=low_stock', { token: tenantA.token });
    assert.equal(lowStock.status, 200);
    assert.equal(lowStock.body.data.products.length, 1);
    assert.equal(lowStock.body.data.products[0].stockStatus, 'low_stock');

    // Filter by status=inactive
    const inactiveRes = await apiRequest('/api/products?status=inactive', { token: tenantA.token });
    assert.equal(inactiveRes.status, 200);
    assert.equal(inactiveRes.body.data.products.length, 1);
    assert.equal(inactiveRes.body.data.products[0].sku, 'SKU-PRT-999');

    // Pagination & sorting
    const page1 = await apiRequest('/api/products?sortBy=sellingPrice&sortOrder=desc&page=1&limit=2', {
      token: tenantA.token,
    });
    assert.equal(page1.status, 200);
    assert.equal(page1.body.data.products.length, 2);
    assert.equal(page1.body.data.pagination.total, 3);
    assert.equal(page1.body.data.pagination.totalPages, 2);
    assert.ok(
      page1.body.data.products[0].sellingPrice >= page1.body.data.products[1].sellingPrice,
    );

    const page2 = await apiRequest('/api/products?sortBy=sellingPrice&sortOrder=desc&page=2&limit=2', {
      token: tenantA.token,
    });
    assert.equal(page2.status, 200);
    assert.equal(page2.body.data.products.length, 1);

    // CSV export
    const csvRes = await apiRequest('/api/products/export', {
      token: tenantA.token,
      parseAs: 'text',
    });
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.body, /SKU-SCN-101/);
    assert.match(csvRes.body, /SKU-LBL-202/);
  });

  it('6, 7, 15. Enforces strict company-level product & category isolation and blocks cross-company access/overrides', async () => {
    // Tenant B can reuse the exact same SKU & category code without conflict!
    const catBRes = await apiRequest('/api/categories', {
      method: 'POST',
      token: tenantB.token,
      body: { name: 'Office Electronics Pro', code: 'CAT-ELC-PRO' },
    });
    assert.equal(catBRes.status, 201);
    const catB = catBRes.body.data.category;

    const prodBRes = await apiRequest('/api/products', {
      method: 'POST',
      token: tenantB.token,
      body: {
        name: 'Tenant B Scanner',
        sku: 'SKU-SCN-101',
        categoryId: catB.id,
        purchasePrice: 40,
        sellingPrice: 80,
        stockQuantity: 10,
        minStockLevel: 3,
      },
    });
    assert.equal(prodBRes.status, 201);
    const prodB = prodBRes.body.data.product;

    // Tenant A cannot read, edit, or delete Tenant B's category or product
    const readCatCross = await apiRequest(`/api/categories/${catB.id}`, { token: tenantA.token });
    assert.equal(readCatCross.status, 404);

    const editCatCross = await apiRequest(`/api/categories/${catB.id}`, {
      method: 'PUT',
      token: tenantA.token,
      body: { name: 'Hijack', code: 'HJK' },
    });
    assert.equal(editCatCross.status, 404);

    const delCatCross = await apiRequest(`/api/categories/${catB.id}`, {
      method: 'DELETE',
      token: tenantA.token,
    });
    assert.equal(delCatCross.status, 404);

    const readProdCross = await apiRequest(`/api/products/${prodB.id}`, { token: tenantA.token });
    assert.equal(readProdCross.status, 404);

    const editProdCross = await apiRequest(`/api/products/${prodB.id}`, {
      method: 'PUT',
      token: tenantA.token,
      body: {
        name: 'Hijack',
        sku: 'HIJACK',
        purchasePrice: 1,
        sellingPrice: 2,
      },
    });
    assert.equal(editProdCross.status, 404);

    const delProdCross = await apiRequest(`/api/products/${prodB.id}`, {
      method: 'DELETE',
      token: tenantA.token,
    });
    assert.equal(delProdCross.status, 404);

    // Tenant A cannot assign Tenant B's categoryId to a Tenant A product
    const crossCategoryAssign = await apiRequest('/api/products', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: 'Cross Cat Product',
        sku: 'SKU-CROSS-1',
        categoryId: catB.id,
        purchasePrice: 10,
        sellingPrice: 20,
      },
    });
    assert.equal(crossCategoryAssign.status, 400);

    // Tenant A cannot adjust Tenant B's product stock
    const crossAdjust = await apiRequest('/api/inventory/adjustments', {
      method: 'POST',
      token: tenantA.token,
      body: {
        productId: prodB.id,
        adjustmentType: 'adjustment_in',
        quantity: 5,
      },
    });
    assert.equal(crossAdjust.status, 404);

    // Reject client-supplied companyId/company_id overrides in body, query, and header
    const bodyOverride = await apiRequest('/api/products', {
      method: 'POST',
      token: tenantA.token,
      body: {
        company_id: tenantB.company.id,
        name: 'Override Attempt',
        sku: 'SKU-OVR-1',
        purchasePrice: 10,
        sellingPrice: 20,
      },
    });
    assert.equal(bodyOverride.status, 403);

    const queryOverride = await apiRequest(`/api/products?companyId=${tenantB.company.id}`, {
      token: tenantA.token,
    });
    assert.equal(queryOverride.status, 403);

    const headerOverride = await apiRequest('/api/inventory', {
      token: tenantA.token,
      headers: { 'x-company-id': String(tenantB.company.id) },
    });
    assert.equal(headerOverride.status, 403);

    // Multi-company user Marcus Vance isolation check
    const company1Session = await loginAndSelectCompany(
      'marcus.vance@bizflow-demo.local',
      'bizflow-enterprise',
    );
    const company2Session = await loginAndSelectCompany(
      'marcus.vance@bizflow-demo.local',
      'bizflow-logistics-annex',
    );
    const c1Prods = await apiRequest('/api/products', { token: company1Session.token });
    const c2Prods = await apiRequest('/api/products', { token: company2Session.token });
    assert.ok(c1Prods.body.data.products.length >= 6);
    assert.equal(c2Prods.body.data.products.length, 0);
  });

  it('8, 9, 10, 11. Performs stock increase, decrease, prevents negative stock, preserves immutable ledger, and reconciles balances', async () => {
    const prodList = await apiRequest('/api/products?search=SKU-SCN-101', { token: tenantA.token });
    const scanner = prodList.body.data.products[0];
    assert.equal(scanner.stockQuantity, 20);

    // 8. Stock increase (+15 -> 35)
    const incRes = await apiRequest('/api/inventory/adjustments', {
      method: 'POST',
      token: tenantA.token,
      body: {
        productId: scanner.id,
        adjustmentType: 'adjustment_in',
        quantity: 15,
        warehouseLocation: 'Main Warehouse',
        notes: 'Emergency restock',
      },
    });
    assert.equal(incRes.status, 201);
    assert.equal(incRes.body.data.product.stockQuantity, 35);
    assert.equal(incRes.body.data.transaction.transactionType, 'adjustment_in');
    assert.equal(incRes.body.data.transaction.quantityBefore, 20);
    assert.equal(incRes.body.data.transaction.quantityChange, 15);
    assert.equal(incRes.body.data.transaction.quantityAfter, 35);

    // 9. Stock decrease (-10 via damage_out -> 25)
    const decRes = await apiRequest('/api/inventory/adjustments', {
      method: 'POST',
      token: tenantA.token,
      body: {
        productId: scanner.id,
        adjustmentType: 'damage_out',
        quantity: 10,
        warehouseLocation: 'Main Warehouse',
        notes: 'Damaged in transit',
      },
    });
    assert.equal(decRes.status, 201);
    assert.equal(decRes.body.data.product.stockQuantity, 25);
    assert.equal(decRes.body.data.transaction.transactionType, 'damage_out');
    assert.equal(decRes.body.data.transaction.quantityBefore, 35);
    assert.equal(decRes.body.data.transaction.quantityChange, -10);
    assert.equal(decRes.body.data.transaction.quantityAfter, 25);

    // Cycle count adjustment (25 -> 22 => adjustment_out -3)
    const cycleRes = await apiRequest('/api/inventory/adjustments', {
      method: 'POST',
      token: tenantA.token,
      body: {
        productId: scanner.id,
        adjustmentType: 'cycle_count',
        countedQuantity: 22,
        notes: 'Physical count verification',
      },
    });
    assert.equal(cycleRes.status, 201);
    assert.equal(cycleRes.body.data.product.stockQuantity, 22);
    assert.equal(cycleRes.body.data.transaction.transactionType, 'adjustment_out');
    assert.equal(cycleRes.body.data.transaction.quantityChange, -3);

    // 10. Negative stock prevention (requesting -25 when only 22 available -> 409)
    const negRes = await apiRequest('/api/inventory/adjustments', {
      method: 'POST',
      token: tenantA.token,
      body: {
        productId: scanner.id,
        adjustmentType: 'adjustment_out',
        quantity: 25,
      },
    });
    assert.equal(negRes.status, 409);
    assert.match(negRes.body.message, /Insufficient stock/i);

    // Verify stock remains 22
    const checkProd = await apiRequest(`/api/products/${scanner.id}`, { token: tenantA.token });
    assert.equal(checkProd.body.data.product.stockQuantity, 22);

    // Verify historical ledger entries cannot be edited or deleted via API
    const txnId = incRes.body.data.transaction.id;
    const putLedger = await apiRequest(`/api/inventory/transactions/${txnId}`, {
      method: 'PUT',
      token: tenantA.token,
      body: { quantityChange: 999 },
    });
    assert.equal(putLedger.status, 404);

    const delLedger = await apiRequest(`/api/inventory/transactions/${txnId}`, {
      method: 'DELETE',
      token: tenantA.token,
    });
    assert.equal(delLedger.status, 404);

    // Inventory transactions date range & type filtering
    const today = new Date().toISOString().slice(0, 10);
    const txnFilterRes = await apiRequest(
      `/api/inventory/transactions?productId=${scanner.id}&transactionType=adjustment&startDate=${today}&endDate=${today}`,
      { token: tenantA.token },
    );
    assert.equal(txnFilterRes.status, 200);
    assert.equal(txnFilterRes.body.data.transactions.length, 3);

    // Invalid date range rejected
    const badDatesRes = await apiRequest(
      '/api/inventory/transactions?startDate=2026-12-10&endDate=2026-12-01',
      { token: tenantA.token },
    );
    assert.equal(badDatesRes.status, 400);

    // 11. Inventory reconciliation check (both Tenant A and seeded Company 1)
    const reconA = await apiRequest('/api/inventory/reconciliation', { token: tenantA.token });
    assert.equal(reconA.status, 200);
    assert.equal(reconA.body.data.isBalanced, true);
    assert.equal(reconA.body.data.discrepancyCount, 0);

    const reconSeeded = await apiRequest('/api/inventory/reconciliation', {
      token: seededAdmin.token,
    });
    assert.equal(reconSeeded.status, 200);
    assert.equal(reconSeeded.body.data.isBalanced, true);
    assert.equal(reconSeeded.body.data.discrepancyCount, 0);
  });

  it('12. Serializes concurrent stock adjustments via row-level FOR UPDATE locking and preserves exact balance', async () => {
    // Create a dedicated product with stock = 10
    const prodRes = await apiRequest('/api/products', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: 'Concurrency Test Widget',
        sku: 'SKU-CONC-001',
        purchasePrice: 10,
        sellingPrice: 20,
        stockQuantity: 10,
        minStockLevel: 2,
      },
    });
    assert.equal(prodRes.status, 201);
    const product = prodRes.body.data.product;

    // Fire 5 parallel deductions of 4 units each (total requested = 20, available = 10)
    // Exactly 2 must succeed (10 -> 6 -> 2), and 3 must fail with 409 Insufficient stock!
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        apiRequest('/api/inventory/adjustments', {
          method: 'POST',
          token: tenantA.token,
          body: {
            productId: product.id,
            adjustmentType: 'adjustment_out',
            quantity: 4,
            notes: `Concurrent deduction #${idx + 1}`,
          },
        }),
      ),
    );

    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    assert.equal(successes.length, 2, 'Exactly 2 parallel deductions of 4 from 10 should succeed');
    assert.equal(conflicts.length, 3, 'Remaining 3 deductions must be rejected with 409');

    // Now fire 4 parallel additions (+3 each = +12) -> final balance must be 2 + 12 = 14
    const addResults = await Promise.all(
      Array.from({ length: 4 }, (_, idx) =>
        apiRequest('/api/inventory/adjustments', {
          method: 'POST',
          token: tenantA.token,
          body: {
            productId: product.id,
            adjustmentType: 'adjustment_in',
            quantity: 3,
            notes: `Concurrent addition #${idx + 1}`,
          },
        }),
      ),
    );
    assert.ok(addResults.every((r) => r.status === 201));

    const finalProduct = await apiRequest(`/api/products/${product.id}`, { token: tenantA.token });
    assert.equal(finalProduct.status, 200);
    assert.equal(finalProduct.body.data.product.stockQuantity, 14);

    // Verify reconciliation holds true after concurrent operations
    const reconRes = await apiRequest('/api/inventory/reconciliation', { token: tenantA.token });
    assert.equal(reconRes.status, 200);
    assert.equal(reconRes.body.data.isBalanced, true);
    assert.equal(reconRes.body.data.discrepancyCount, 0);
  });

  it('14. Enforces RBAC permissions across Staff, Manager, and Admin roles', async () => {
    // Staff: can read products, categories, inventory; forbidden from create/update/delete/adjust
    const staffProdRead = await apiRequest('/api/products', { token: seededStaff.token });
    assert.equal(staffProdRead.status, 200);

    const staffCatRead = await apiRequest('/api/categories', { token: seededStaff.token });
    assert.equal(staffCatRead.status, 200);

    const staffInvRead = await apiRequest('/api/inventory', { token: seededStaff.token });
    assert.equal(staffInvRead.status, 200);

    const staffProdCreate = await apiRequest('/api/products', {
      method: 'POST',
      token: seededStaff.token,
      body: {
        name: 'Unauthorized Staff Product',
        sku: 'SKU-STF-1',
        purchasePrice: 10,
        sellingPrice: 20,
      },
    });
    assert.equal(staffProdCreate.status, 403);

    const staffCatCreate = await apiRequest('/api/categories', {
      method: 'POST',
      token: seededStaff.token,
      body: { name: 'Unauthorized Cat', code: 'CAT-NO' },
    });
    assert.equal(staffCatCreate.status, 403);

    const staffAdjust = await apiRequest('/api/inventory/adjustments', {
      method: 'POST',
      token: seededStaff.token,
      body: {
        productId: staffProdRead.body.data.products[0].id,
        adjustmentType: 'adjustment_in',
        quantity: 1,
      },
    });
    assert.equal(staffAdjust.status, 403);

    // Manager: can read and create/update/adjust, but forbidden from products:delete & categories:delete
    const mgrDeleteProd = await apiRequest(
      `/api/products/${staffProdRead.body.data.products[0].id}`,
      {
        method: 'DELETE',
        token: seededManager.token,
      },
    );
    assert.equal(mgrDeleteProd.status, 403);

    const mgrDeleteCat = await apiRequest(
      `/api/categories/${staffCatRead.body.data.categories[0].id}`,
      {
        method: 'DELETE',
        token: seededManager.token,
      },
    );
    assert.equal(mgrDeleteCat.status, 403);
  });

  it('Soft-deletes (archives) products while preserving historical ledger and allowing SKU reuse', async () => {
    const createRes = await apiRequest('/api/products', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: 'Archivable Item',
        sku: 'SKU-ARC-01',
        purchasePrice: 12,
        sellingPrice: 25,
        stockQuantity: 5,
      },
    });
    assert.equal(createRes.status, 201);
    const prodId = createRes.body.data.product.id;

    const delRes = await apiRequest(`/api/products/${prodId}`, {
      method: 'DELETE',
      token: tenantA.token,
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.data.product.status, 'discontinued');
    assert.ok(delRes.body.data.product.deletedAt);

    // Archived product is excluded from active catalog reads
    const getDeleted = await apiRequest(`/api/products/${prodId}`, { token: tenantA.token });
    assert.equal(getDeleted.status, 404);

    // Historical ledger rows remain preserved in DB
    const txnCheck = await query(
      `SELECT COUNT(*)::int AS cnt FROM inventory_transactions WHERE company_id = $1 AND product_id = $2`,
      [tenantA.company.id, prodId],
    );
    assert.equal(txnCheck.rows[0].cnt, 1);

    // Partial unique index allows reusing SKU-ARC-01 after soft deletion
    const reuseRes = await apiRequest('/api/products', {
      method: 'POST',
      token: tenantA.token,
      body: {
        name: 'Archivable Item Reborn',
        sku: 'SKU-ARC-01',
        purchasePrice: 15,
        sellingPrice: 30,
        stockQuantity: 0,
      },
    });
    assert.equal(reuseRes.status, 201);
  });
});
