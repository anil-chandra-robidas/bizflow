import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';
import { closePool, query } from '../src/config/db.js';
import env from '../src/config/env.js';
import { authenticate, requireActiveMembership } from '../src/middlewares/auth.middleware.js';
import {
  requireAnyPermission,
  requirePermission,
  requireRole,
} from '../src/middlewares/authorize.middleware.js';
import { errorHandler, notFoundHandler } from '../src/middlewares/errorHandler.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
  requireCompanyResource,
} from '../src/middlewares/tenant.middleware.js';
import apiRoutes from '../src/routes/index.js';

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'BizFlow@2026';

let server;
let baseUrl;
const createdTestIds = {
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

function createTestServerApp() {
  const testApp = express();
  testApp.use(express.json({ limit: '1mb' }));
  testApp.use('/api', apiRoutes);

  // Test-only protected routes exercising reusable RBAC and tenant-isolation middleware
  testApp.get(
    '/api/_test/rbac/roles-manage',
    authenticate,
    requireActiveMembership,
    requireCompanyContext,
    requirePermission('roles:manage'),
    (req, res) => {
      res.status(200).json({ success: true, companyId: req.companyId, role: req.auth.role.slug });
    },
  );

  testApp.get(
    '/api/_test/rbac/products-delete',
    authenticate,
    requireActiveMembership,
    requireCompanyContext,
    requirePermission('products:delete'),
    (req, res) => {
      res.status(200).json({ success: true, companyId: req.companyId, role: req.auth.role.slug });
    },
  );

  testApp.get(
    '/api/_test/rbac/admin-only',
    authenticate,
    requireActiveMembership,
    requireRole('super_admin', 'admin'),
    (req, res) => {
      res.status(200).json({ success: true, role: req.auth.role.slug });
    },
  );

  testApp.get(
    '/api/_test/rbac/sales-or-purchases',
    authenticate,
    requireActiveMembership,
    requireAnyPermission('sales:create', 'purchases:create'),
    (req, res) => {
      res.status(200).json({ success: true });
    },
  );

  testApp.post(
    '/api/_test/tenant/no-override',
    authenticate,
    requireActiveMembership,
    requireCompanyContext,
    rejectClientCompanyOverride,
    (req, res) => {
      res.status(200).json({ success: true, companyId: req.companyId });
    },
  );

  testApp.get(
    '/api/_test/tenant/products/:id',
    authenticate,
    requireActiveMembership,
    requireCompanyContext,
    rejectClientCompanyOverride,
    requireCompanyResource(
      async (req) => {
        const productId = Number(req.params.id);
        if (!Number.isInteger(productId) || productId <= 0) return null;
        const { rows } = await query(
          `SELECT id, company_id, sku, name
           FROM products
           WHERE id = $1 AND deleted_at IS NULL
           LIMIT 1`,
          [productId],
        );
        return rows[0] || null;
      },
      { resourceName: 'Product' },
    ),
    async (req, res) => {
      // Also verify parameterized company-scoped query returns only rows for req.companyId
      const { rows } = await query(
        `SELECT id, company_id, sku, name
         FROM products
         WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
        [Number(req.params.id), req.companyId],
      );
      res.status(200).json({ success: true, data: rows[0] || null });
    },
  );

  testApp.use(notFoundHandler);
  testApp.use(errorHandler);
  return testApp;
}

async function createTempCompanyWithAdminRole(slugSuffix) {
  const { rows: companyRows } = await query(
    `INSERT INTO companies (name, slug, currency_code, default_tax_rate, is_active)
     VALUES ($1, $2, 'USD', 5.00, TRUE)
     RETURNING id, name, slug`,
    [`Test Co ${slugSuffix}`, `test-co-${slugSuffix}`],
  );
  const company = companyRows[0];
  createdTestIds.companyIds.push(Number(company.id));

  const { rows: roleRows } = await query(
    `INSERT INTO roles (company_id, name, slug, description, is_system)
     VALUES ($1, 'Admin', 'admin', 'Test Admin Role', TRUE)
     RETURNING id, slug`,
    [company.id],
  );
  const role = roleRows[0];

  await query(
    `INSERT INTO role_permissions (role_id, permission_id)
     SELECT $1, id FROM permissions WHERE code IN ('dashboard:read', 'products:read')`,
    [role.id],
  );

  return { company, role };
}

async function createTempUser({ email, status = 'active', password = DEMO_PASSWORD }) {
  const pwHash = await bcrypt.hash(password, 10);
  const { rows } = await query(
    `INSERT INTO users (full_name, email, password_hash, status)
     VALUES ($1, $2, $3, $4)
     RETURNING id, email, status, token_version`,
    ['Temp Test User', email, pwHash, status],
  );
  const user = rows[0];
  createdTestIds.userIds.push(Number(user.id));
  return user;
}

describe('BizFlow ERP — Authentication & Multi-Tenant Authorization', () => {
  let thirdCompany;

  before(async () => {
    const testApp = createTestServerApp();
    server = http.createServer(testApp);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;

    // Create an extra company that demo users do NOT belong to (for unauthorized selection/switch tests)
    thirdCompany = await createTempCompanyWithAdminRole(`isolated-${Date.now()}`);
  });

  after(async () => {
    // Clean up only temporary records created by this test suite
    if (createdTestIds.userIds.length > 0) {
      await query('DELETE FROM company_memberships WHERE user_id = ANY($1::bigint[])', [
        createdTestIds.userIds,
      ]);
      await query('DELETE FROM users WHERE id = ANY($1::bigint[])', [createdTestIds.userIds]);
    }
    if (createdTestIds.companyIds.length > 0) {
      await query('DELETE FROM company_memberships WHERE company_id = ANY($1::bigint[])', [
        createdTestIds.companyIds,
      ]);
      await query('DELETE FROM roles WHERE company_id = ANY($1::bigint[])', [
        createdTestIds.companyIds,
      ]);
      await query('DELETE FROM companies WHERE id = ANY($1::bigint[])', [
        createdTestIds.companyIds,
      ]);
    }

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closePool();
  });

  it('1 & 5. Valid single-company login issues company-scoped JWT with required claims and no password hash', async () => {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'sarah.jenkins@bizflow-demo.local', password: DEMO_PASSWORD },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.requiresCompanySelection, false);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.user.email, 'sarah.jenkins@bizflow-demo.local');
    assert.equal(res.body.data.user.password_hash, undefined);
    assert.equal(res.body.data.user.passwordHash, undefined);
    assert.equal(JSON.stringify(res.body).includes('password_hash'), false);
    assert.equal(res.body.data.company.slug, 'bizflow-enterprise');
    assert.equal(res.body.data.membership.role.slug, 'super_admin');
    assert.ok(res.body.data.permissions.includes('roles:manage'));

    const claims = jwt.verify(res.body.data.token, env.jwt.secret, { algorithms: ['HS256'] });
    assert.equal(Number.isInteger(claims.sub), true);
    assert.equal(claims.companyId, res.body.data.company.id);
    assert.equal(claims.membershipId, res.body.data.membership.id);
    assert.equal(claims.roleId, res.body.data.membership.role.id);
    assert.equal(Number.isInteger(claims.tokenVersion), true);

    // Verify GET /api/auth/me returns active session and never leaks password hashes
    const meRes = await apiRequest('/api/auth/me', { token: res.body.data.token });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.email, 'sarah.jenkins@bizflow-demo.local');
    assert.equal(meRes.body.data.company.slug, 'bizflow-enterprise');
    assert.equal(meRes.body.data.availableCompanies.length, 1);
    assert.equal(JSON.stringify(meRes.body).includes('password_hash'), false);
  });

  it('2 & 3. Invalid password and unknown email return identical generic 401 errors', async () => {
    const wrongPwRes = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'sarah.jenkins@bizflow-demo.local', password: 'WrongPassword!123' },
    });

    const unknownEmailRes = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'nobody.here@bizflow-demo.local', password: DEMO_PASSWORD },
    });

    assert.equal(wrongPwRes.status, 401);
    assert.equal(unknownEmailRes.status, 401);
    assert.equal(wrongPwRes.body.success, false);
    assert.equal(unknownEmailRes.body.success, false);
    assert.equal(wrongPwRes.body.message, 'Invalid email or password.');
    assert.equal(unknownEmailRes.body.message, wrongPwRes.body.message);
  });

  it('Validates login input fields cleanly', async () => {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'not-an-email', password: '' },
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.ok(Array.isArray(res.body.errors));
  });

  it('4. Inactive (suspended) user is blocked on login and on authenticated requests', async () => {
    const tempUser = await createTempUser({
      email: `suspended-${Date.now()}@bizflow-test.local`,
      status: 'active',
    });
    await query(
      `INSERT INTO company_memberships (user_id, company_id, role_id, status)
       VALUES ($1, $2, $3, 'active')`,
      [tempUser.id, thirdCompany.company.id, thirdCompany.role.id],
    );

    const loginOk = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: tempUser.email, password: DEMO_PASSWORD },
    });
    assert.equal(loginOk.status, 200);
    const token = loginOk.body.data.token;

    // Suspend user
    await query(`UPDATE users SET status = 'suspended' WHERE id = $1`, [tempUser.id]);

    const suspendedLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: tempUser.email, password: DEMO_PASSWORD },
    });
    assert.equal(suspendedLogin.status, 403);

    const suspendedMe = await apiRequest('/api/auth/me', { token });
    assert.equal(suspendedMe.status, 403);
  });

  it('6, 7, 8 & 9. Multi-company login, company selection, unauthorized selection rejection, and company switching', async () => {
    // Marcus Vance belongs to BizFlow Enterprise (admin) & BizFlow Logistics Annex (manager)
    const loginRes = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'marcus.vance@bizflow-demo.local', password: DEMO_PASSWORD },
    });

    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.requiresCompanySelection, true);
    assert.ok(loginRes.body.data.selectionToken);
    assert.equal(loginRes.body.data.token, undefined);
    assert.equal(loginRes.body.data.companies.length, 2);

    const enterpriseOpt = loginRes.body.data.companies.find(
      (c) => c.slug === 'bizflow-enterprise',
    );
    const annexOpt = loginRes.body.data.companies.find(
      (c) => c.slug === 'bizflow-logistics-annex',
    );
    assert.ok(enterpriseOpt);
    assert.ok(annexOpt);
    assert.equal(enterpriseOpt.role.slug, 'admin');
    assert.equal(annexOpt.role.slug, 'manager');

    // Selection token must NOT be accepted on /api/auth/me
    const selectionAsAccessRes = await apiRequest('/api/auth/me', {
      token: loginRes.body.data.selectionToken,
    });
    assert.equal(selectionAsAccessRes.status, 401);

    // 8. Unauthorized company selection must fail with 403
    const unauthSelectRes = await apiRequest('/api/auth/select-company', {
      method: 'POST',
      body: {
        selectionToken: loginRes.body.data.selectionToken,
        companyId: Number(thirdCompany.company.id),
      },
    });
    assert.equal(unauthSelectRes.status, 403);

    // 7. Valid company selection -> BizFlow Enterprise
    const selectRes = await apiRequest('/api/auth/select-company', {
      method: 'POST',
      body: {
        selectionToken: loginRes.body.data.selectionToken,
        companyId: enterpriseOpt.companyId,
      },
    });
    assert.equal(selectRes.status, 200);
    assert.equal(selectRes.body.data.requiresCompanySelection, false);
    assert.equal(selectRes.body.data.company.slug, 'bizflow-enterprise');
    assert.equal(selectRes.body.data.membership.role.slug, 'admin');
    assert.ok(selectRes.body.data.permissions.includes('products:delete'));

    const enterpriseToken = selectRes.body.data.token;

    // Access token must NOT be accepted as a selectionToken on /api/auth/select-company
    const accessAsSelectionRes = await apiRequest('/api/auth/select-company', {
      method: 'POST',
      body: {
        selectionToken: enterpriseToken,
        companyId: annexOpt.companyId,
      },
    });
    assert.equal(accessAsSelectionRes.status, 401);

    // 9. Unauthorized company switch must fail with 403
    const unauthSwitchRes = await apiRequest('/api/auth/switch-company', {
      method: 'POST',
      token: enterpriseToken,
      body: { companyId: Number(thirdCompany.company.id) },
    });
    assert.equal(unauthSwitchRes.status, 403);

    // 9. Valid company switch -> BizFlow Logistics Annex (different company-scoped role & permissions)
    const switchRes = await apiRequest('/api/auth/switch-company', {
      method: 'POST',
      token: enterpriseToken,
      body: { companyId: annexOpt.companyId },
    });
    assert.equal(switchRes.status, 200);
    assert.equal(switchRes.body.data.company.slug, 'bizflow-logistics-annex');
    assert.equal(switchRes.body.data.membership.role.slug, 'manager');
    assert.equal(switchRes.body.data.permissions.includes('products:delete'), false);

    // Verify switched token permissions on RBAC endpoint
    const annexToken = switchRes.body.data.token;
    const deletePermEnterprise = await apiRequest('/api/_test/rbac/products-delete', {
      token: enterpriseToken,
    });
    const deletePermAnnex = await apiRequest('/api/_test/rbac/products-delete', {
      token: annexToken,
    });
    assert.equal(deletePermEnterprise.status, 200);
    assert.equal(deletePermAnnex.status, 403);
  });

  it('10. Inactive membership blocks login and authenticated requests', async () => {
    const tempUser = await createTempUser({
      email: `inactive-mem-${Date.now()}@bizflow-test.local`,
    });
    const { rows: memRows } = await query(
      `INSERT INTO company_memberships (user_id, company_id, role_id, status)
       VALUES ($1, $2, $3, 'active')
       RETURNING id`,
      [tempUser.id, thirdCompany.company.id, thirdCompany.role.id],
    );
    const membershipId = memRows[0].id;

    const loginOk = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: tempUser.email, password: DEMO_PASSWORD },
    });
    assert.equal(loginOk.status, 200);
    const token = loginOk.body.data.token;

    await query(`UPDATE company_memberships SET status = 'suspended' WHERE id = $1`, [
      membershipId,
    ]);

    const blockedLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: tempUser.email, password: DEMO_PASSWORD },
    });
    assert.equal(blockedLogin.status, 403);

    const blockedMe = await apiRequest('/api/auth/me', { token });
    assert.equal(blockedMe.status, 403);
  });

  it('11. Inactive company blocks login and authenticated requests', async () => {
    const { company, role } = await createTempCompanyWithAdminRole(`inactive-${Date.now()}`);
    const tempUser = await createTempUser({
      email: `inactive-co-${Date.now()}@bizflow-test.local`,
    });
    await query(
      `INSERT INTO company_memberships (user_id, company_id, role_id, status)
       VALUES ($1, $2, $3, 'active')`,
      [tempUser.id, company.id, role.id],
    );

    const loginOk = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: tempUser.email, password: DEMO_PASSWORD },
    });
    assert.equal(loginOk.status, 200);
    const token = loginOk.body.data.token;

    await query(`UPDATE companies SET is_active = FALSE WHERE id = $1`, [company.id]);

    const blockedLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: tempUser.email, password: DEMO_PASSWORD },
    });
    assert.equal(blockedLogin.status, 403);

    const blockedMe = await apiRequest('/api/auth/me', { token });
    assert.equal(blockedMe.status, 403);
  });

  it('12. Invalid and expired JWTs are rejected safely with 401', async () => {
    const noHeader = await apiRequest('/api/auth/me');
    assert.equal(noHeader.status, 401);

    const malformed = await apiRequest('/api/auth/me', { token: 'not.a.valid.jwt' });
    assert.equal(malformed.status, 401);

    const wrongSecretToken = jwt.sign(
      {
        sub: 1,
        companyId: 1,
        membershipId: 1,
        roleId: 1,
        tokenVersion: 1,
        tokenType: 'access',
      },
      'wrong-secret-key',
      { algorithm: 'HS256', expiresIn: '1h' },
    );
    const wrongSecretRes = await apiRequest('/api/auth/me', { token: wrongSecretToken });
    assert.equal(wrongSecretRes.status, 401);

    const expiredToken = jwt.sign(
      {
        sub: 1,
        companyId: 1,
        membershipId: 1,
        roleId: 1,
        tokenVersion: 1,
        tokenType: 'access',
      },
      env.jwt.secret,
      { algorithm: 'HS256', expiresIn: '-10s' },
    );
    const expiredRes = await apiRequest('/api/auth/me', { token: expiredToken });
    assert.equal(expiredRes.status, 401);
    assert.equal(expiredRes.body.message, 'Authentication token has expired.');
  });

  it('13. Missing permissions and insufficient roles are blocked with 403', async () => {
    // David Kim is Staff in BizFlow Enterprise (has sales:create, lacks roles:manage & admin role)
    const staffLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'david.kim@bizflow-demo.local', password: DEMO_PASSWORD },
    });
    assert.equal(staffLogin.status, 200);
    const staffToken = staffLogin.body.data.token;

    const allowedAny = await apiRequest('/api/_test/rbac/sales-or-purchases', {
      token: staffToken,
    });
    assert.equal(allowedAny.status, 200);

    const missingPerm = await apiRequest('/api/_test/rbac/roles-manage', {
      token: staffToken,
    });
    assert.equal(missingPerm.status, 403);

    const missingRole = await apiRequest('/api/_test/rbac/admin-only', {
      token: staffToken,
    });
    assert.equal(missingRole.status, 403);

    // Sarah Jenkins (Super Admin) passes both
    const superLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'sarah.jenkins@bizflow-demo.local', password: DEMO_PASSWORD },
    });
    const superPerm = await apiRequest('/api/_test/rbac/roles-manage', {
      token: superLogin.body.data.token,
    });
    assert.equal(superPerm.status, 200);
  });

  it('14. Cross-company resource access and client companyId overrides are blocked', async () => {
    const loginRes = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'marcus.vance@bizflow-demo.local', password: DEMO_PASSWORD },
    });
    const enterpriseOpt = loginRes.body.data.companies.find(
      (c) => c.slug === 'bizflow-enterprise',
    );
    const annexOpt = loginRes.body.data.companies.find(
      (c) => c.slug === 'bizflow-logistics-annex',
    );

    const selectAnnex = await apiRequest('/api/auth/select-company', {
      method: 'POST',
      body: {
        selectionToken: loginRes.body.data.selectionToken,
        companyId: annexOpt.companyId,
      },
    });
    const annexToken = selectAnnex.body.data.token;

    // Seeded product id=1 belongs to BizFlow Enterprise (companyId=1)
    const { rows: prodRows } = await query(
      `SELECT id, company_id FROM products WHERE company_id = $1 AND deleted_at IS NULL ORDER BY id LIMIT 1`,
      [enterpriseOpt.companyId],
    );
    const company1ProductId = Number(prodRows[0].id);

    // Authenticated for Company 2 (Annex), trying to read Company 1's product -> 403
    const crossCompanyRead = await apiRequest(
      `/api/_test/tenant/products/${company1ProductId}`,
      { token: annexToken },
    );
    assert.equal(crossCompanyRead.status, 403);

    // Client attempting to override companyId via body, query, or header -> 403
    const bodyOverride = await apiRequest('/api/_test/tenant/no-override', {
      method: 'POST',
      token: annexToken,
      body: { companyId: enterpriseOpt.companyId },
    });
    assert.equal(bodyOverride.status, 403);

    const queryOverride = await apiRequest(
      `/api/_test/tenant/no-override?companyId=${enterpriseOpt.companyId}`,
      { method: 'POST', token: annexToken },
    );
    assert.equal(queryOverride.status, 403);

    const headerOverride = await apiRequest('/api/_test/tenant/no-override', {
      method: 'POST',
      token: annexToken,
      headers: { 'x-company-id': String(enterpriseOpt.companyId) },
    });
    assert.equal(headerOverride.status, 403);

    // Switching to Company 1 legitimately grants access to Company 1's product
    const switchEnterprise = await apiRequest('/api/auth/switch-company', {
      method: 'POST',
      token: annexToken,
      body: { companyId: enterpriseOpt.companyId },
    });
    const sameCompanyRead = await apiRequest(
      `/api/_test/tenant/products/${company1ProductId}`,
      { token: switchEnterprise.body.data.token },
    );
    assert.equal(sameCompanyRead.status, 200);
    assert.equal(Number(sameCompanyRead.body.data.company_id), enterpriseOpt.companyId);
  });

  it('15. Token version invalidation (logout) revokes previously issued access and selection tokens', async () => {
    const tempUser = await createTempUser({
      email: `logout-test-${Date.now()}@bizflow-test.local`,
    });
    await query(
      `INSERT INTO company_memberships (user_id, company_id, role_id, status)
       VALUES ($1, $2, $3, 'active')`,
      [tempUser.id, thirdCompany.company.id, thirdCompany.role.id],
    );

    const loginRes = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: tempUser.email, password: DEMO_PASSWORD },
    });
    assert.equal(loginRes.status, 200);
    const oldToken = loginRes.body.data.token;

    const beforeLogoutMe = await apiRequest('/api/auth/me', { token: oldToken });
    assert.equal(beforeLogoutMe.status, 200);

    const logoutRes = await apiRequest('/api/auth/logout', {
      method: 'POST',
      token: oldToken,
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.success, true);

    // Old token must now fail with 401 due to incremented token_version
    const afterLogoutMe = await apiRequest('/api/auth/me', { token: oldToken });
    assert.equal(afterLogoutMe.status, 401);

    // A pre-logout company selection token must also be invalidated after logout
    const staleSelectionToken = jwt.sign(
      { sub: Number(tempUser.id), tokenVersion: 1, tokenType: 'company_selection' },
      env.jwt.secret,
      { algorithm: 'HS256', expiresIn: '10m' },
    );
    const staleSelectRes = await apiRequest('/api/auth/select-company', {
      method: 'POST',
      token: staleSelectionToken,
      body: { companyId: Number(thirdCompany.company.id) },
    });
    assert.equal(staleSelectRes.status, 401);

    // Logging in again issues a token with the new tokenVersion
    const reloginRes = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: tempUser.email, password: DEMO_PASSWORD },
    });
    assert.equal(reloginRes.status, 200);
    const newClaims = jwt.verify(reloginRes.body.data.token, env.jwt.secret, {
      algorithms: ['HS256'],
    });
    assert.equal(newClaims.tokenVersion, 2);

    const newMe = await apiRequest('/api/auth/me', { token: reloginRes.body.data.token });
    assert.equal(newMe.status, 200);
  });
});
