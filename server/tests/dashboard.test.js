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
  userIds: [],
  companyIds: [],
};

async function apiRequest(path, { method = 'GET', token, body, headers = {} } = {}) {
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

  const payload = await response.json();
  return { status: response.status, body: payload };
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

describe('BizFlow ERP — Dashboard API & Tenant Isolation', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (cleanupIds.companyIds.length > 0) {
      await query(`DELETE FROM activity_logs WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM income WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM expenses WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM sale_items WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM sales WHERE company_id = ANY($1::bigint[])`, [
        cleanupIds.companyIds,
      ]);
      await query(`DELETE FROM customers WHERE company_id = ANY($1::bigint[])`, [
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

  it('rejects unauthenticated requests to all dashboard endpoints with 401', async () => {
    const endpoints = [
      '/api/dashboard/summary',
      '/api/dashboard/sales-analytics',
      '/api/dashboard/recent-activities',
      '/api/dashboard/notifications',
      '/api/dashboard/search?q=chair',
    ];

    for (const endpoint of endpoints) {
      const res = await apiRequest(endpoint);
      assert.equal(res.status, 401, `Expected 401 for ${endpoint}`);
      assert.equal(res.body.success, false);
    }
  });

  it('returns accurate seeded SQL metrics for BizFlow Enterprise', async () => {
    const session = await loginSingleCompany('sarah.jenkins@bizflow-demo.local');

    const summaryRes = await apiRequest('/api/dashboard/summary?range=6m', {
      token: session.token,
    });
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryRes.body.success, true);

    const { company, kpis, lowStockProducts, topSellingProducts, recentOrders, recentTransactions } =
      summaryRes.body.data;

    assert.equal(company.name, 'BizFlow Enterprise');
    assert.equal(company.currencyCode, 'USD');

    // Verified against database/seeds/seed.sql
    assert.equal(kpis.totalRevenue, 3736);
    assert.equal(kpis.totalExpenses, 8095);
    assert.equal(kpis.netProfit, -4359);
    assert.equal(kpis.totalSalesCount, 2);
    assert.equal(kpis.totalSalesAmount, 5801.5);
    assert.equal(kpis.pendingReceivables, 2065.5);
    assert.equal(kpis.totalProductsCount, 6);
    assert.equal(kpis.lowStockCount, 2);
    assert.equal(kpis.outOfStockCount, 1);
    assert.equal(kpis.totalCustomersCount, 3);

    assert.ok(Array.isArray(lowStockProducts));
    assert.equal(lowStockProducts.length, 2);
    assert.equal(lowStockProducts[0].sku, 'SKU-RTR-502');
    assert.equal(lowStockProducts[0].status, 'out_of_stock');
    assert.equal(lowStockProducts[1].sku, 'SKU-DSK-310');
    assert.equal(lowStockProducts[1].status, 'low_stock');

    assert.ok(topSellingProducts.length >= 2);
    assert.ok(recentOrders.length === 2);
    assert.equal(recentOrders[0].invoiceNumber, 'INV-2026-1049');
    assert.equal(recentOrders[1].invoiceNumber, 'INV-2026-1048');

    assert.equal(recentTransactions.length, 5);
    assert.ok(recentTransactions.some((t) => t.direction === 'credit'));
    assert.ok(recentTransactions.some((t) => t.direction === 'debit'));
  });

  it('returns monthly revenue vs expenses, sales overview series, and sales by category', async () => {
    const session = await loginSingleCompany('sarah.jenkins@bizflow-demo.local');

    const analyticsRes = await apiRequest('/api/dashboard/sales-analytics?range=6m', {
      token: session.token,
    });
    assert.equal(analyticsRes.status, 200);
    const data = analyticsRes.body.data;

    assert.equal(data.monthlyRevenueVsExpenses.length, 6);
    assert.equal(data.salesOverviewSeries.length, 6);
    assert.ok(data.salesByCategory.length >= 3);

    const categoryTotal = data.salesByCategory.reduce((acc, item) => acc + item.revenue, 0);
    assert.ok(Math.abs(categoryTotal - data.totalCategoryRevenue) < 0.05);

    const activitiesRes = await apiRequest('/api/dashboard/recent-activities?limit=5', {
      token: session.token,
    });
    assert.equal(activitiesRes.status, 200);
    assert.ok(activitiesRes.body.data.activities.length >= 4);
    assert.ok(activitiesRes.body.data.activities[0].actorName);

    const notificationsRes = await apiRequest('/api/dashboard/notifications', {
      token: session.token,
    });
    assert.equal(notificationsRes.status, 200);
    assert.equal(notificationsRes.body.data.unreadCount, 2);
    assert.ok(notificationsRes.body.data.notifications.length >= 2);
  });

  it('supports date range filters and rejects invalid custom dates with 400', async () => {
    const session = await loginSingleCompany('sarah.jenkins@bizflow-demo.local');

    const range7d = await apiRequest('/api/dashboard/summary?range=7d', {
      token: session.token,
    });
    assert.equal(range7d.status, 200);
    assert.equal(range7d.body.data.dateRange.range, '7d');

    const rangeAll = await apiRequest('/api/dashboard/summary?range=all', {
      token: session.token,
    });
    assert.equal(rangeAll.status, 200);
    assert.equal(rangeAll.body.data.kpis.totalRevenue, 3736);

    const badRange = await apiRequest(
      '/api/dashboard/summary?range=custom&startDate=2026-12-10&endDate=2026-12-01',
      { token: session.token },
    );
    assert.equal(badRange.status, 400);

    const invalidParam = await apiRequest('/api/dashboard/summary?range=invalid_range', {
      token: session.token,
    });
    assert.equal(invalidParam.status, 400);
  });

  it('enforces RBAC permissions on dashboard and search endpoints', async () => {
    const slug = `rbac-dash-${Date.now()}`;
    const { rows: compRows } = await query(
      `INSERT INTO companies (name, slug, currency_code) VALUES ($1, $2, 'USD') RETURNING id`,
      ['RBAC Test Co', slug],
    );
    const companyId = compRows[0].id;
    cleanupIds.companyIds.push(companyId);

    const { rows: roleRows } = await query(
      `INSERT INTO roles (company_id, name, slug, is_system)
       VALUES ($1, 'Restricted Viewer', 'restricted_viewer', FALSE)
       RETURNING id`,
      [companyId],
    );
    const roleId = roleRows[0].id;

    // Grant only products:read (no dashboard:read, no customers:read, no sales:read)
    await query(
      `INSERT INTO role_permissions (role_id, permission_id)
       SELECT $1, id FROM permissions WHERE code = 'products:read'`,
      [roleId],
    );

    const pwHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const { rows: userRows } = await query(
      `INSERT INTO users (full_name, email, password_hash, status)
       VALUES ($1, $2, $3, 'active') RETURNING id`,
      ['Restricted User', `restricted.${Date.now()}@bizflow-test.local`, pwHash],
    );
    const userId = userRows[0].id;
    cleanupIds.userIds.push(userId);

    await query(
      `INSERT INTO company_memberships (user_id, company_id, role_id, status)
       VALUES ($1, $2, $3, 'active')`,
      [userId, companyId, roleId],
    );

    const session = await loginSingleCompany(
      (await query(`SELECT email FROM users WHERE id = $1`, [userId])).rows[0].email,
    );

    const summaryRes = await apiRequest('/api/dashboard/summary', { token: session.token });
    assert.equal(summaryRes.status, 403);

    const analyticsRes = await apiRequest('/api/dashboard/sales-analytics', {
      token: session.token,
    });
    assert.equal(analyticsRes.status, 403);

    const activitiesRes = await apiRequest('/api/dashboard/recent-activities', {
      token: session.token,
    });
    assert.equal(activitiesRes.status, 403);

    // Search is allowed because user has products:read, and must not leak customers/sales
    const searchRes = await apiRequest('/api/dashboard/search?q=test', { token: session.token });
    assert.equal(searchRes.status, 200);
    assert.deepEqual(searchRes.body.data.customers, []);
    assert.deepEqual(searchRes.body.data.sales, []);
  });

  it('enforces strict company-level tenant isolation and rejects companyId overrides', async () => {
    // Marcus Vance belongs to both BizFlow Enterprise (Company 1) and BizFlow Logistics Annex (Company 2)
    const annexSession = await loginAndSelectCompany(
      'marcus.vance@bizflow-demo.local',
      'bizflow-logistics-annex',
    );

    // 1. Company 2 must see only Company 2 data (empty/zero), never Company 1's seeded data
    const summaryRes = await apiRequest('/api/dashboard/summary?range=6m', {
      token: annexSession.token,
    });
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryRes.body.data.company.name, 'BizFlow Logistics Annex');
    assert.equal(summaryRes.body.data.kpis.totalRevenue, 0);
    assert.equal(summaryRes.body.data.kpis.totalExpenses, 0);
    assert.equal(summaryRes.body.data.kpis.totalSalesCount, 0);
    assert.equal(summaryRes.body.data.kpis.totalProductsCount, 0);
    assert.equal(summaryRes.body.data.kpis.totalCustomersCount, 0);
    assert.deepEqual(summaryRes.body.data.lowStockProducts, []);
    assert.deepEqual(summaryRes.body.data.recentOrders, []);
    assert.deepEqual(summaryRes.body.data.recentTransactions, []);

    const activitiesRes = await apiRequest('/api/dashboard/recent-activities', {
      token: annexSession.token,
    });
    assert.equal(activitiesRes.status, 200);
    assert.deepEqual(activitiesRes.body.data.activities, []);

    // Search for Company 1's SKU/Customer from Company 2 returns nothing
    const searchRes = await apiRequest('/api/dashboard/search?q=Ergonomic', {
      token: annexSession.token,
    });
    assert.equal(searchRes.status, 200);
    assert.deepEqual(searchRes.body.data.products, []);

    // 2. Attempting to override company_id via query or headers must be rejected with 403
    const queryOverride = await apiRequest('/api/dashboard/summary?companyId=1', {
      token: annexSession.token,
    });
    assert.equal(queryOverride.status, 403);

    const snakeOverride = await apiRequest('/api/dashboard/sales-analytics?company_id=1', {
      token: annexSession.token,
    });
    assert.equal(snakeOverride.status, 403);

    const headerOverride = await apiRequest('/api/dashboard/recent-activities', {
      token: annexSession.token,
      headers: { 'x-company-id': '1' },
    });
    assert.equal(headerOverride.status, 403);

    // 3. Notifications & analytics for Company 2 must also be isolated
    const annexNotifRes = await apiRequest('/api/dashboard/notifications', {
      token: annexSession.token,
    });
    assert.equal(annexNotifRes.status, 200);
    assert.equal(annexNotifRes.body.data.unreadCount, 0);
    assert.deepEqual(annexNotifRes.body.data.notifications, []);

    const annexAnalyticsRes = await apiRequest('/api/dashboard/sales-analytics?range=30d', {
      token: annexSession.token,
    });
    assert.equal(annexAnalyticsRes.status, 200);
    assert.equal(annexAnalyticsRes.body.data.dateRange.salesGranularity, 'day');
    assert.equal(annexAnalyticsRes.body.data.salesOverviewSeries.length, 30);
    assert.deepEqual(annexAnalyticsRes.body.data.salesByCategory, []);
  });

  it('supports valid custom date range and daily sales overview granularity', async () => {
    const session = await loginSingleCompany('sarah.jenkins@bizflow-demo.local');

    const today = new Date();
    const endDate = today.toISOString().slice(0, 10);
    const startObj = new Date(today.getTime() - 10 * 24 * 60 * 60 * 1000);
    const startDate = startObj.toISOString().slice(0, 10);

    const customSummary = await apiRequest(
      `/api/dashboard/summary?range=custom&startDate=${startDate}&endDate=${endDate}`,
      { token: session.token },
    );
    assert.equal(customSummary.status, 200);
    assert.equal(customSummary.body.data.dateRange.range, 'custom');
    assert.equal(customSummary.body.data.dateRange.startDate, startDate);
    assert.equal(customSummary.body.data.dateRange.endDate, endDate);
    assert.equal(customSummary.body.data.kpis.totalRevenue, 3736);

    const customAnalytics = await apiRequest(
      `/api/dashboard/sales-analytics?range=custom&startDate=${startDate}&endDate=${endDate}`,
      { token: session.token },
    );
    assert.equal(customAnalytics.status, 200);
    assert.equal(customAnalytics.body.data.dateRange.salesGranularity, 'day');
    assert.equal(customAnalytics.body.data.salesOverviewSeries.length, 11);
  });
});
