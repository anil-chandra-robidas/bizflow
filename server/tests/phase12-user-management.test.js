import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { closePool, query } from '../src/config/db.js';
import { removeCompanyMembership } from '../src/services/user.service.js';

const TEST_PASSWORD = 'Phase12-Test-Password-93!';
const cleanup = { companyIds: [], userIds: [] };
let server;
let baseUrl;
let tenantA;
let tenantB;
let memberA;
let memberA2;
let memberB;
let targetA;
let targetAMembershipB;
let managerRoleA;
let viewerRoleA;
let overprivilegedRoleA;
let systemRoleA;
let managerRoleB;

async function request(path, { method = 'GET', token, body, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function createCompany(name, suffix) {
  const { rows } = await query(
    `INSERT INTO companies (name, slug, currency_code, is_active)
     VALUES ($1, $2, 'USD', TRUE)
     RETURNING id`,
    [name, `phase12-${suffix}`],
  );
  const companyId = Number(rows[0].id);
  cleanup.companyIds.push(companyId);
  return companyId;
}

async function createRole(companyId, name, slug, permissionCodes, { isSystem = false } = {}) {
  const { rows } = await query(
    `INSERT INTO roles (company_id, name, slug, is_system)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [companyId, name, slug, isSystem],
  );
  const roleId = Number(rows[0].id);
  if (permissionCodes.length) {
    await query(
      `INSERT INTO role_permissions (role_id, permission_id)
       SELECT $1, id FROM permissions WHERE code = ANY($2::text[])`,
      [roleId, permissionCodes],
    );
  }
  return roleId;
}

async function createUserMembership(companyId, roleId, email) {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 6);
  const { rows: userRows } = await query(
    `INSERT INTO users (full_name, email, password_hash, status)
     VALUES ($1, $2, $3, 'active')
     RETURNING id`,
    [email.split('@')[0], email, passwordHash],
  );
  const userId = Number(userRows[0].id);
  cleanup.userIds.push(userId);
  const { rows: membershipRows } = await query(
    `INSERT INTO company_memberships (user_id, company_id, role_id, status)
     VALUES ($1, $2, $3, 'active')
     RETURNING id`,
    [userId, companyId, roleId],
  );
  return { userId, membershipId: Number(membershipRows[0].id), email };
}

async function login(email) {
  const response = await request('/api/auth/login', {
    method: 'POST',
    body: { email, password: TEST_PASSWORD },
  });
  assert.equal(response.status, 200);
  return response.body.data.token;
}

describe('Phase 12 company user and role administration', () => {
  let tokenA;
  let tokenA2;
  let createdRole;
  let legacyInvited;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const suffix = Date.now();
    tenantA = await createCompany('Phase 12 Tenant A', `a-${suffix}`);
    tenantB = await createCompany('Phase 12 Tenant B', `b-${suffix}`);
    managerRoleA = await createRole(
      tenantA,
      'Tenant A Manager',
      `tenant-a-manager-${suffix}`,
      ['users:manage', 'roles:manage', 'products:read'],
    );
    viewerRoleA = await createRole(
      tenantA,
      'Tenant A Viewer',
      `tenant-a-viewer-${suffix}`,
      ['products:read'],
    );
    overprivilegedRoleA = await createRole(
      tenantA,
      'Tenant A Elevated',
      `tenant-a-elevated-${suffix}`,
      ['products:read', 'products:create'],
    );
    systemRoleA = await createRole(
      tenantA,
      'Tenant A System',
      `tenant-a-system-${suffix}`,
      ['products:read'],
      { isSystem: true },
    );
    managerRoleB = await createRole(
      tenantB,
      'Tenant B Manager',
      `tenant-b-manager-${suffix}`,
      ['users:manage', 'roles:manage'],
    );
    memberA = await createUserMembership(tenantA, managerRoleA, `phase12.a.${suffix}@example.test`);
    memberA2 = await createUserMembership(tenantA, managerRoleA, `phase12.a2.${suffix}@example.test`);
    targetA = await createUserMembership(tenantA, viewerRoleA, `phase12.target.${suffix}@example.test`);
    const { rows: sharedMembershipRows } = await query(
      `INSERT INTO company_memberships (user_id, company_id, role_id, status)
       VALUES ($1, $2, $3, 'active')
       RETURNING id`,
      [targetA.userId, tenantB, managerRoleB],
    );
    targetAMembershipB = Number(sharedMembershipRows[0].id);
    memberB = await createUserMembership(tenantB, managerRoleB, `phase12.b.${suffix}@example.test`);
    tokenA = await login(memberA.email);
    tokenA2 = await login(memberA2.email);
  });

  after(async () => {
    if (cleanup.companyIds.length) {
      await query('DELETE FROM activity_logs WHERE company_id = ANY($1::bigint[])', [cleanup.companyIds]);
      await query('DELETE FROM company_memberships WHERE company_id = ANY($1::bigint[])', [cleanup.companyIds]);
      await query('DELETE FROM roles WHERE company_id = ANY($1::bigint[])', [cleanup.companyIds]);
      await query('DELETE FROM companies WHERE id = ANY($1::bigint[])', [cleanup.companyIds]);
    }
    if (cleanup.userIds.length) {
      await query('DELETE FROM company_memberships WHERE user_id = ANY($1::bigint[])', [cleanup.userIds]);
      await query('DELETE FROM users WHERE id = ANY($1::bigint[])', [cleanup.userIds]);
    }
    if (server) await new Promise((resolve) => server.close(resolve));
    await closePool();
  });

  it('scopes membership search and details to the authenticated company', async () => {
    const list = await request('/api/users?search=phase12.a.', { token: tokenA });
    assert.equal(list.status, 200);
    assert.equal(list.body.data.memberships.length, 1);
    assert.equal(Number(list.body.data.memberships[0].companyId), tenantA);
    assert.equal(list.body.data.memberships[0].email, memberA.email);

    const paged = await request(
      `/api/users?status=members&roleId=${managerRoleA}&sortBy=email&sortOrder=desc&page=1&limit=1`,
      { token: tokenA },
    );
    assert.equal(paged.status, 200);
    assert.equal(paged.body.data.pagination.total, 2);
    assert.equal(paged.body.data.memberships.length, 1);

    const crossTenantRead = await request(`/api/users/${memberB.membershipId}`, { token: tokenA });
    assert.equal(crossTenantRead.status, 404);
    const override = await request('/api/users', {
      token: tokenA,
      headers: { 'x-company-id': String(tenantB) },
    });
    assert.equal(override.status, 403);
  });

  it('creates least-privilege custom roles and rejects duplicate or unknown permissions', async () => {
    const created = await request('/api/roles', {
      method: 'POST',
      token: tokenA,
      body: { name: 'Stock Reader', description: 'Read-only stock access', permissionCodes: ['products:read'] },
    });
    assert.equal(created.status, 201);
    createdRole = created.body.data.role;
    assert.deepEqual(createdRole.permissions.map((permission) => permission.code), ['products:read']);

    const duplicate = await request('/api/roles', {
      method: 'POST',
      token: tokenA,
      body: { name: 'stock reader', permissionCodes: [] },
    });
    assert.equal(duplicate.status, 409);

    const unknownPermission = await request('/api/roles', {
      method: 'POST',
      token: tokenA,
      body: { name: 'Unknown Permission', permissionCodes: ['unregistered:wildcard'] },
    });
    assert.equal(unknownPermission.status, 400);
  });

  it('updates role metadata and permissions atomically within the actor permission subset', async () => {
    const updated = await request(`/api/roles/${createdRole.id}`, {
      method: 'PATCH',
      token: tokenA,
      body: {
        name: 'Stock Reader',
        description: 'Updated read-only stock access',
        permissionCodes: ['products:read'],
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.role.description, 'Updated read-only stock access');

    const escalation = await request(`/api/roles/${createdRole.id}`, {
      method: 'PATCH',
      token: tokenA,
      body: {
        name: 'Stock Reader',
        description: 'Attempt to elevate',
        permissionCodes: ['products:read', 'products:create'],
      },
    });
    assert.equal(escalation.status, 403);
    const detail = await request(`/api/roles/${createdRole.id}/permissions`, { token: tokenA });
    assert.equal(detail.status, 200);
    assert.deepEqual(detail.body.data.role.permissions.map((permission) => permission.code), ['products:read']);
  });

  it('assigns a company role, prevents escalation, and enforces role assignment constraints', async () => {
    const assigned = await request(`/api/users/${targetA.membershipId}/role`, {
      method: 'PATCH',
      token: tokenA,
      body: { roleId: createdRole.id },
    });
    assert.equal(assigned.status, 200);
    assert.equal(assigned.body.data.membership.role.name, 'Stock Reader');

    const escalation = await request(`/api/users/${targetA.membershipId}/role`, {
      method: 'PATCH',
      token: tokenA,
      body: { roleId: overprivilegedRoleA },
    });
    assert.equal(escalation.status, 403);

    const crossTenantRole = await request(`/api/users/${targetA.membershipId}/role`, {
      method: 'PATCH',
      token: tokenA,
      body: { roleId: managerRoleB },
    });
    assert.equal(crossTenantRole.status, 404);

    const selfRoleChange = await request(`/api/users/${memberA.membershipId}/role`, {
      method: 'PATCH',
      token: tokenA,
      body: { roleId: viewerRoleA },
    });
    assert.equal(selfRoleChange.status, 409);

    const selfRemoval = await request(`/api/users/${memberA.membershipId}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(selfRemoval.status, 409);
  });

  it('suspends and reactivates memberships without changing global user state', async () => {
    const suspend = await request(`/api/users/${targetA.membershipId}/status`, {
      method: 'PATCH',
      token: tokenA,
      body: { status: 'suspended' },
    });
    assert.equal(suspend.status, 200);
    assert.equal(suspend.body.data.membership.status, 'suspended');

    const reactivate = await request(`/api/users/${targetA.membershipId}/status`, {
      method: 'PATCH',
      token: tokenA,
      body: { status: 'active' },
    });
    assert.equal(reactivate.status, 200);
    assert.equal(reactivate.body.data.membership.status, 'active');

    const { rows } = await query('SELECT status FROM users WHERE id = $1', [targetA.userId]);
    assert.equal(rows[0].status, 'active');
  });

  it('protects system/assigned roles and prevents deleting roles used by members', async () => {
    const systemEdit = await request(`/api/roles/${systemRoleA}`, {
      method: 'PATCH',
      token: tokenA,
      body: { name: 'Changed System Role' },
    });
    assert.equal(systemEdit.status, 409);
    const systemDelete = await request(`/api/roles/${systemRoleA}`, { method: 'DELETE', token: tokenA });
    assert.equal(systemDelete.status, 409);

    const assignedDelete = await request(`/api/roles/${managerRoleA}`, { method: 'DELETE', token: tokenA });
    assert.equal(assignedDelete.status, 409);

    const crossTenantRole = await request(`/api/roles/${managerRoleB}`, { token: tokenA });
    assert.equal(crossTenantRole.status, 404);

    const unusedRole = await request('/api/roles', {
      method: 'POST',
      token: tokenA,
      body: { name: 'Unused Role', permissionCodes: [] },
    });
    assert.equal(unusedRole.status, 201);
    const deleted = await request(`/api/roles/${unusedRole.body.data.role.id}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(deleted.status, 200);
  });

  it('rejects permission changes that would remove the last active role manager and rolls back', async () => {
    const response = await request(`/api/roles/${managerRoleA}/permissions`, {
      method: 'PUT',
      token: tokenA,
      body: { permissionCodes: ['users:manage', 'products:read'] },
    });
    assert.equal(response.status, 409);

    const { rows } = await query(
      `SELECT p.code
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = $1
       ORDER BY p.code`,
      [managerRoleA],
    );
    assert(rows.some((row) => row.code === 'roles:manage'));
    assert(rows.some((row) => row.code === 'users:manage'));
    assert.equal(
      rows.filter((row) => row.code === 'users:manage').length,
      1,
    );

    const removeUserManagement = await request(`/api/roles/${managerRoleA}/permissions`, {
      method: 'PUT',
      token: tokenA,
      body: { permissionCodes: ['roles:manage', 'products:read'] },
    });
    assert.equal(removeUserManagement.status, 409);
    const { rows: unchangedRows } = await query(
      `SELECT p.code
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = $1`,
      [managerRoleA],
    );
    assert(unchangedRows.some((row) => row.code === 'users:manage'));
  });

  it('does not activate legacy invited memberships without invitation redemption', async () => {
    const { rows } = await query(
      `UPDATE company_memberships SET status = 'invited'
       WHERE id = $1 RETURNING id`,
      [targetA.membershipId],
    );
    legacyInvited = rows[0].id;
    const changeRole = await request(`/api/users/${legacyInvited}/role`, {
      method: 'PATCH',
      token: tokenA,
      body: { roleId: managerRoleA },
    });
    assert.equal(changeRole.status, 409);
    const activate = await request(`/api/users/${legacyInvited}/status`, {
      method: 'PATCH',
      token: tokenA,
      body: { status: 'active' },
    });
    assert.equal(activate.status, 409);
  });

  it('rejects unauthorized removal without users:manage', async () => {
    const suffix = `${Date.now()}-unauthorized`;
    const viewerActor = await createUserMembership(
      tenantA,
      viewerRoleA,
      `phase12.viewer.${suffix}@example.test`,
    );
    const unauthorizedTarget = await createUserMembership(
      tenantA,
      viewerRoleA,
      `phase12.viewer-target.${suffix}@example.test`,
    );
    const viewerToken = await login(viewerActor.email);
    const removal = await request(`/api/users/${unauthorizedTarget.membershipId}`, {
      method: 'DELETE',
      token: viewerToken,
    });
    assert.equal(removal.status, 403);

    const { rows: targetRows } = await query(
      `SELECT id
       FROM company_memberships
       WHERE id = $1 AND company_id = $2`,
      [unauthorizedTarget.membershipId, tenantA],
    );
    assert.equal(targetRows.length, 1);

    await query(
      `DELETE FROM company_memberships
       WHERE id = ANY($1::bigint[])`,
      [[viewerActor.membershipId, unauthorizedTarget.membershipId]],
    );
    await query(
      `DELETE FROM users WHERE id = ANY($1::bigint[])`,
      [[viewerActor.userId, unauthorizedTarget.userId]],
    );
  });

  it('rejects removal when users:manage was revoked before the removal transaction', async () => {
    const suffix = `${Date.now()}-revoked`;
    const revocationRoleA = await createRole(
      tenantA,
      'Revocable Administrator',
      `tenant-a-revocable-${suffix}`,
      ['users:manage', 'roles:manage', 'products:read'],
    );
    const revocationActor = await createUserMembership(
      tenantA,
      revocationRoleA,
      `phase12.revocation.${suffix}@example.test`,
    );
    const revocationTarget = await createUserMembership(
      tenantA,
      viewerRoleA,
      `phase12.revocation-target.${suffix}@example.test`,
    );

    await query(
      `DELETE FROM role_permissions
       WHERE role_id = $1
         AND permission_id = (SELECT id FROM permissions WHERE code = 'users:manage')`,
      [revocationRoleA],
    );

    await assert.rejects(
      () => removeCompanyMembership(
        tenantA,
        revocationActor.userId,
        revocationActor.membershipId,
        revocationTarget.membershipId,
      ),
      (error) => error.statusCode === 403,
    );

    const { rows: targetRows } = await query(
      `SELECT id
       FROM company_memberships
       WHERE id = $1 AND company_id = $2`,
      [revocationTarget.membershipId, tenantA],
    );
    assert.equal(targetRows.length, 1);

    const { rows: auditRows } = await query(
      `SELECT id
       FROM activity_logs
       WHERE company_id = $1
         AND entity_type = 'company_membership'
         AND entity_id = $2
         AND action = 'user.membership_removed'`,
      [tenantA, revocationTarget.membershipId],
    );
    assert.equal(auditRows.length, 0);

    await query(
      `INSERT INTO role_permissions (role_id, permission_id)
       SELECT $1, id FROM permissions WHERE code = 'users:manage'
       ON CONFLICT DO NOTHING`,
      [revocationRoleA],
    );
    await query(
      `DELETE FROM company_memberships
       WHERE id = ANY($1::bigint[])`,
      [[revocationActor.membershipId, revocationTarget.membershipId]],
    );
    await query(
      `DELETE FROM role_permissions WHERE role_id = $1`,
      [revocationRoleA],
    );
    await query(`DELETE FROM roles WHERE id = $1`, [revocationRoleA]);
    await query(
      `DELETE FROM users WHERE id = ANY($1::bigint[])`,
      [[revocationActor.userId, revocationTarget.userId]],
    );
  });

  it('revalidates the actor membership and rejects a suspended or stale membership', async () => {
    const suffix = `${Date.now()}-stale-actor`;
    const staleRoleA = await createRole(
      tenantA,
      'Stale Actor Administrator',
      `tenant-a-stale-actor-${suffix}`,
      ['users:manage', 'roles:manage', 'products:read'],
    );
    const staleActor = await createUserMembership(
      tenantA,
      staleRoleA,
      `phase12.stale-actor.${suffix}@example.test`,
    );
    const staleTarget = await createUserMembership(
      tenantA,
      viewerRoleA,
      `phase12.stale-target.${suffix}@example.test`,
    );

    await query(
      `UPDATE company_memberships SET status = 'suspended' WHERE id = $1`,
      [staleActor.membershipId],
    );

    await assert.rejects(
      () => removeCompanyMembership(
        tenantA,
        staleActor.userId,
        staleActor.membershipId,
        staleTarget.membershipId,
      ),
      (error) => error.statusCode === 403,
    );

    const { rows: targetRows } = await query(
      `SELECT id
       FROM company_memberships
       WHERE id = $1 AND company_id = $2`,
      [staleTarget.membershipId, tenantA],
    );
    assert.equal(targetRows.length, 1);

    await query(
      `UPDATE company_memberships SET status = 'active' WHERE id = $1`,
      [staleActor.membershipId],
    );
    await query(
      `UPDATE users SET status = 'suspended' WHERE id = $1`,
      [staleActor.userId],
    );

    await assert.rejects(
      () => removeCompanyMembership(
        tenantA,
        staleActor.userId,
        staleActor.membershipId,
        staleTarget.membershipId,
      ),
      (error) => error.statusCode === 403,
    );

    await query(
      `UPDATE users SET status = 'active' WHERE id = $1`,
      [staleActor.userId],
    );
    await query(
      `DELETE FROM company_memberships
       WHERE id = ANY($1::bigint[])`,
      [[staleActor.membershipId, staleTarget.membershipId]],
    );
    await query(`DELETE FROM role_permissions WHERE role_id = $1`, [staleRoleA]);
    await query(`DELETE FROM roles WHERE id = $1`, [staleRoleA]);
    await query(
      `DELETE FROM users WHERE id = ANY($1::bigint[])`,
      [[staleActor.userId, staleTarget.userId]],
    );
  });

  it('cross-company membership removal is tenant-safe', async () => {
    const removal = await request(`/api/users/${memberB.membershipId}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(removal.status, 404);

    const { rows } = await query(
      `SELECT id
       FROM company_memberships
       WHERE id = $1 AND company_id = $2`,
      [memberB.membershipId, tenantB],
    );
    assert.equal(rows.length, 1);
  });

  it('serializes concurrent permission revocation and membership removal', async () => {
    const suffix = `${Date.now()}-concurrent-permission`;
    const revocationRoleA = await createRole(
      tenantA,
      'Concurrent Revocable Administrator',
      `tenant-a-concurrent-revocable-${suffix}`,
      ['users:manage', 'roles:manage', 'products:read'],
    );
    const revocationActor = await createUserMembership(
      tenantA,
      revocationRoleA,
      `phase12.concurrent-actor.${suffix}@example.test`,
    );
    const revocationTarget2 = await createUserMembership(
      tenantA,
      viewerRoleA,
      `phase12.concurrent-target.${suffix}@example.test`,
    );

    const revocationToken = await login(revocationActor.email);
    const outcomes = await Promise.all([
      request(`/api/users/${revocationTarget2.membershipId}`, {
        method: 'DELETE',
        token: revocationToken,
      }),
      request(`/api/roles/${revocationRoleA}/permissions`, {
        method: 'PUT',
        token: revocationToken,
        body: { permissionCodes: ['roles:manage', 'products:read'] },
      }),
    ]);

    const removalOutcome = outcomes[0];
    const roleOutcome = outcomes[1];
    assert.equal(roleOutcome.status, 200);
    assert([200, 403].includes(removalOutcome.status));

    const { rows: targetRows } = await query(
      `SELECT id
       FROM company_memberships
       WHERE id = $1 AND company_id = $2`,
      [revocationTarget2.membershipId, tenantA],
    );
    assert.equal(targetRows.length, removalOutcome.status === 200 ? 0 : 1);

    await query(
      `DELETE FROM company_memberships
       WHERE id = ANY($1::bigint[])`,
      [[revocationActor.membershipId, revocationTarget2.membershipId]],
    );
    await query(`DELETE FROM role_permissions WHERE role_id = $1`, [revocationRoleA]);
    await query(`DELETE FROM roles WHERE id = $1`, [revocationRoleA]);
    await query(
      `DELETE FROM users WHERE id = ANY($1::bigint[])`,
      [[revocationActor.userId, revocationTarget2.userId]],
    );
  });

  it('returns one result for concurrent removal of the same membership', async () => {
    const suffix = `${Date.now()}-concurrent-removal`;
    const concurrentRoleA = await createRole(
      tenantA,
      'Concurrent Removal Administrator',
      `tenant-a-concurrent-removal-${suffix}`,
      ['users:manage', 'roles:manage', 'products:read'],
    );
    const concurrentActor = await createUserMembership(
      tenantA,
      concurrentRoleA,
      `phase12.concurrent-actor.${suffix}@example.test`,
    );
    const revocationTarget3 = await createUserMembership(
      tenantA,
      viewerRoleA,
      `phase12.concurrent-removal-target.${suffix}@example.test`,
    );

    const revocationToken = await login(concurrentActor.email);
    const outcomes = await Promise.all([
      request(`/api/users/${revocationTarget3.membershipId}`, {
        method: 'DELETE',
        token: revocationToken,
      }),
      request(`/api/users/${revocationTarget3.membershipId}`, {
        method: 'DELETE',
        token: revocationToken,
      }),
    ]);

    assert.equal(outcomes.filter((result) => result.status === 200).length, 1);
    assert.equal(outcomes.filter((result) => result.status === 404).length, 1);

    const { rows: targetRows } = await query(
      `SELECT id
       FROM company_memberships
       WHERE id = $1 AND company_id = $2`,
      [revocationTarget3.membershipId, tenantA],
    );
    assert.equal(targetRows.length, 0);

    const { rows: auditRows } = await query(
      `SELECT id
       FROM activity_logs
       WHERE company_id = $1
         AND entity_type = 'company_membership'
         AND entity_id = $2
         AND action = 'user.membership_removed'`,
      [tenantA, revocationTarget3.membershipId],
    );
    assert.equal(auditRows.length, 1);

    await query(
      `DELETE FROM company_memberships
       WHERE id = ANY($1::bigint[])`,
      [[concurrentActor.membershipId]],
    );
    await query(`DELETE FROM role_permissions WHERE role_id = $1`, [concurrentRoleA]);
    await query(`DELETE FROM roles WHERE id = $1`, [concurrentRoleA]);
    await query(
      `DELETE FROM users WHERE id = $1`,
      [concurrentActor.userId],
    );
  });

  it('rolls back membership deletion when audit insertion fails', async () => {
    const revokeTarget = await createUserMembership(
      tenantA,
      viewerRoleA,
      `phase12.audit-failure.${Date.now()}@example.test`,
    );

    await query(
      `CREATE OR REPLACE FUNCTION fail_phase12_membership_removal_audit()
       RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF NEW.action = 'user.membership_removed' THEN
           RAISE EXCEPTION 'forced audit failure';
         END IF;
         RETURN NEW;
       END;
       $$`,
    );
    await query(
      `CREATE TRIGGER trg_fail_phase12_membership_removal_audit
       BEFORE INSERT ON activity_logs
       FOR EACH ROW
       EXECUTE FUNCTION fail_phase12_membership_removal_audit()`,
    );

    try {
      const removal = await request(`/api/users/${revokeTarget.membershipId}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(removal.status, 500);

      const { rows: targetRows } = await query(
        `SELECT id
         FROM company_memberships
         WHERE id = $1 AND company_id = $2`,
        [revokeTarget.membershipId, tenantA],
      );
      assert.equal(targetRows.length, 1);

      const { rows: auditRows } = await query(
        `SELECT id
         FROM activity_logs
         WHERE company_id = $1
           AND entity_type = 'company_membership'
           AND entity_id = $2
           AND action = 'user.membership_removed'`,
        [tenantA, revokeTarget.membershipId],
      );
      assert.equal(auditRows.length, 0);
    } finally {
      await query('DROP TRIGGER IF EXISTS trg_fail_phase12_membership_removal_audit ON activity_logs');
      await query('DROP FUNCTION IF EXISTS fail_phase12_membership_removal_audit()');
    }
  });

  it('logs privileged actions and removes only the company membership', async () => {
    await query(
      `UPDATE company_memberships SET status = 'active' WHERE id = $1`,
      [targetA.membershipId],
    );
    const removal = await request(`/api/users/${targetA.membershipId}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(removal.status, 200);
    const { rows: userRows } = await query('SELECT id FROM users WHERE id = $1', [targetA.userId]);
    assert.equal(userRows.length, 1);
    const { rows: otherCompanyMembership } = await query(
      `SELECT id
       FROM company_memberships
       WHERE id = $1 AND company_id = $2 AND user_id = $3`,
      [targetAMembershipB, tenantB, targetA.userId],
    );
    assert.equal(otherCompanyMembership.length, 1);
    const { rows: auditRows } = await query(
      `SELECT action
       FROM activity_logs
       WHERE company_id = $1
         AND entity_type = 'company_membership'
         AND entity_id = $2`,
      [tenantA, targetA.membershipId],
    );
    assert(auditRows.some((row) => row.action === 'user.membership_removed'));
    assert(auditRows.some((row) => row.action === 'user.role_changed'));
  });

  it('serializes competing membership changes and rechecks the actor permission live', async () => {
    const outcomes = await Promise.all([
      request(`/api/users/${memberA2.membershipId}/status`, {
        method: 'PATCH',
        token: tokenA,
        body: { status: 'suspended' },
      }),
      request(`/api/users/${memberA.membershipId}/status`, {
        method: 'PATCH',
        token: tokenA2,
        body: { status: 'suspended' },
      }),
    ]);
    assert.equal(outcomes.filter((result) => result.status === 200).length, 1);
    assert(outcomes.some((result) => result.status === 403 || result.status === 409));
    const { rows } = await query(
      `SELECT COUNT(*)::int AS active_admins
       FROM company_memberships cm
       JOIN role_permissions rp ON rp.role_id = cm.role_id
       JOIN permissions p ON p.id = rp.permission_id
       JOIN users u ON u.id = cm.user_id AND u.status = 'active'
       WHERE cm.company_id = $1
         AND cm.status = 'active'
         AND p.code = 'roles:manage'`,
      [tenantA],
    );
    assert.equal(rows[0].active_admins, 1);
  });
});
