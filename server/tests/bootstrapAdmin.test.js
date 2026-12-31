import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { bootstrapAdmin } from '../src/db/bootstrapAdmin.js';
import { PERMISSION_CATALOG } from '../src/db/permissionCatalog.js';

const { Pool } = pg;
const testDatabaseUrl = process.env.BOOTSTRAP_TEST_DATABASE_URL || '';
let testUrl;
let databaseName;

if (testDatabaseUrl) {
  try {
    testUrl = new URL(testDatabaseUrl);
    databaseName = decodeURIComponent(testUrl.pathname.replace(/^\//, '')).toLowerCase();
  } catch {
    throw new Error('BOOTSTRAP_TEST_DATABASE_URL is not a valid PostgreSQL URL.');
  }

  if (!databaseName.endsWith('_test') || testUrl.hostname.toLowerCase().endsWith('.neon.tech')) {
    throw new Error('Bootstrap integration tests require a dedicated non-Neon *_test database.');
  }
}

describe('Admin bootstrap on a dedicated test database', { skip: !testDatabaseUrl }, () => {
  let databasePool;
  let bootstrapResult;
  let originalPermissionCodes = [];
  let adminInput;
  let originalPassword;
  let replacementPassword;
  const config = {
    nodeEnv: 'test',
    db: {
      connectionString: testDatabaseUrl,
      host: testUrl?.hostname,
      database: databaseName,
    },
  };

  before(async () => {
    databasePool = new Pool({ connectionString: testDatabaseUrl });
    const identity = await databasePool.query('SELECT current_database() AS database_name');
    assert.equal(identity.rows[0]?.database_name?.toLowerCase(), databaseName);
    const permissions = await databasePool.query('SELECT code FROM permissions ORDER BY code');
    originalPermissionCodes = permissions.rows.map((row) => row.code);

    const id = randomUUID();
    originalPassword = randomBytes(24).toString('base64url');
    replacementPassword = randomBytes(24).toString('base64url');
    adminInput = {
      BOOTSTRAP_ADMIN_EMAIL: `bootstrap-${id}@test.invalid`,
      BOOTSTRAP_ADMIN_PASSWORD: originalPassword,
      BOOTSTRAP_ADMIN_NAME: 'Integration Test Owner',
      BOOTSTRAP_COMPANY_NAME: 'Integration Test Company',
      BOOTSTRAP_COMPANY_SLUG: `bootstrap-test-${id}`,
      BOOTSTRAP_COMPANY_CURRENCY_CODE: 'USD',
      BOOTSTRAP_COMPANY_TIMEZONE: 'UTC',
      BOOTSTRAP_COMPANY_DEFAULT_TAX_RATE: '0',
    };
  });

  after(async () => {
    if (databasePool && bootstrapResult) {
      const client = await databasePool.connect();
      try {
        await client.query('BEGIN');
        await client.query('DELETE FROM company_memberships WHERE id = $1', [
          bootstrapResult.membershipId,
        ]);
        await client.query('DELETE FROM role_permissions WHERE role_id = $1', [
          bootstrapResult.roleId,
        ]);
        await client.query('DELETE FROM users WHERE id = $1', [bootstrapResult.userId]);
        await client.query('DELETE FROM roles WHERE id = $1', [bootstrapResult.roleId]);
        await client.query('DELETE FROM companies WHERE id = $1', [bootstrapResult.companyId]);
        await client.query(
          `DELETE FROM permissions
           WHERE code = ANY($1::text[])
             AND NOT (code = ANY($2::text[]))`,
          [PERMISSION_CATALOG.map((permission) => permission.code), originalPermissionCodes],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }
    await databasePool?.end();
  });

  it('creates one company, a full Super Admin role, and refuses a repeat without changing credentials', async () => {
    bootstrapResult = await bootstrapAdmin({
      databasePool,
      config,
      input: adminInput,
    });

    assert.equal(bootstrapResult.permissionCount, 45);

    const { rows } = await databasePool.query(
      `SELECT u.status AS user_status,
              u.token_version,
              cm.status AS membership_status,
              c.slug AS company_slug,
              r.slug AS role_slug,
              COUNT(DISTINCT rp.permission_id)::int AS permission_count
       FROM users u
       JOIN company_memberships cm ON cm.user_id = u.id
       JOIN companies c ON c.id = cm.company_id
       JOIN roles r ON r.id = cm.role_id AND r.company_id = cm.company_id
       JOIN role_permissions rp ON rp.role_id = r.id
       WHERE u.id = $1
       GROUP BY u.id, cm.id, c.id, r.id`,
      [bootstrapResult.userId],
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].user_status, 'active');
    assert.equal(rows[0].membership_status, 'active');
    assert.equal(rows[0].company_slug, adminInput.BOOTSTRAP_COMPANY_SLUG);
    assert.equal(rows[0].role_slug, 'super_admin');
    assert.equal(rows[0].permission_count, 45);
    assert.equal(rows[0].token_version, 1);

    const stored = await databasePool.query(
      'SELECT password_hash FROM users WHERE id = $1',
      [bootstrapResult.userId],
    );
    assert.equal(await bcrypt.compare(originalPassword, stored.rows[0].password_hash), true);

    await assert.rejects(
      bootstrapAdmin({
        databasePool,
        config,
        input: { ...adminInput, BOOTSTRAP_ADMIN_PASSWORD: replacementPassword },
      }),
      /existing users, companies, roles, memberships, or role assignments/i,
    );

    const unchanged = await databasePool.query(
      'SELECT password_hash, token_version FROM users WHERE id = $1',
      [bootstrapResult.userId],
    );
    assert.equal(unchanged.rows[0].token_version, 1);
    assert.equal(await bcrypt.compare(originalPassword, unchanged.rows[0].password_hash), true);
    assert.equal(await bcrypt.compare(replacementPassword, unchanged.rows[0].password_hash), false);
  });
});
