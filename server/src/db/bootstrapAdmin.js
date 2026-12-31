import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { closePool, pool } from '../config/db.js';
import env from '../config/env.js';
import { assertProductionDatabaseIdentity, isApprovedProductionDatabaseTarget } from './migrationSafety.js';
import { REQUIRED_TABLES } from './schemaConstants.js';
import { PERMISSION_CATALOG } from './permissionCatalog.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.resolve(__dirname, '../../../database/migrations');
const BOOTSTRAP_LOCK_ID = 84920174;
const REQUIRED_MIGRATIONS = [
  '001_initial_schema.sql',
  '002_purchase_receipt_events.sql',
  '003_purchase_payment_events.sql',
  '004_financial_write_events.sql',
];
const LOCAL_DATABASE_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function requiredValue(input, name) {
  const value = input[name];
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${name} is required.`);
  }
  return value.trim();
}

function optionalValue(input, name) {
  const value = input[name];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function readBootstrapInputs(input = process.env) {
  const email = requiredValue(input, 'BOOTSTRAP_ADMIN_EMAIL').toLowerCase();
  const password = input.BOOTSTRAP_ADMIN_PASSWORD;
  const fullName = requiredValue(input, 'BOOTSTRAP_ADMIN_NAME');
  const companyName = requiredValue(input, 'BOOTSTRAP_COMPANY_NAME');
  const companySlug = requiredValue(input, 'BOOTSTRAP_COMPANY_SLUG').toLowerCase();
  const currencyCode = requiredValue(input, 'BOOTSTRAP_COMPANY_CURRENCY_CODE').toUpperCase();
  const timezone = requiredValue(input, 'BOOTSTRAP_COMPANY_TIMEZONE');
  const taxRate = requiredValue(input, 'BOOTSTRAP_COMPANY_DEFAULT_TAX_RATE');
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(email) || email.length > 255) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL must be a valid email address of at most 255 characters.');
  }
  if (email === 'demo@bizflow-demo.local') {
    throw new Error('The public demo account cannot be used as the owner account.');
  }
  if (typeof password !== 'string' || password.trim().length < 12) {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD must contain at least 12 non-whitespace characters.');
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error("BOOTSTRAP_ADMIN_PASSWORD must not exceed bcrypt's 72-byte input limit.");
  }
  if (fullName.length > 150) {
    throw new Error('BOOTSTRAP_ADMIN_NAME must not exceed 150 characters.');
  }
  if (companyName.length > 200) {
    throw new Error('BOOTSTRAP_COMPANY_NAME must not exceed 200 characters.');
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(companySlug) || companySlug.length > 120) {
    throw new Error('BOOTSTRAP_COMPANY_SLUG must be a lowercase URL-safe slug of at most 120 characters.');
  }
  if (!/^[A-Z]{3}$/.test(currencyCode)) {
    throw new Error('BOOTSTRAP_COMPANY_CURRENCY_CODE must be a three-letter currency code.');
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
  } catch {
    throw new Error('BOOTSTRAP_COMPANY_TIMEZONE must be a valid IANA timezone.');
  }
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(taxRate) || Number(taxRate) > 100) {
    throw new Error('BOOTSTRAP_COMPANY_DEFAULT_TAX_RATE must be between 0 and 100 with at most two decimals.');
  }

  const companyEmail = optionalValue(input, 'BOOTSTRAP_COMPANY_EMAIL');
  if (companyEmail && !emailPattern.test(companyEmail)) {
    throw new Error('BOOTSTRAP_COMPANY_EMAIL must be a valid email address.');
  }

  return {
    admin: { email, password, fullName },
    company: {
      name: companyName,
      slug: companySlug,
      legalName: optionalValue(input, 'BOOTSTRAP_COMPANY_LEGAL_NAME'),
      taxId: optionalValue(input, 'BOOTSTRAP_COMPANY_TAX_ID'),
      email: companyEmail,
      phone: optionalValue(input, 'BOOTSTRAP_COMPANY_PHONE'),
      address: optionalValue(input, 'BOOTSTRAP_COMPANY_ADDRESS'),
      currencyCode,
      timezone,
      defaultTaxRate: taxRate,
    },
  };
}

function configuredDatabaseTarget(config) {
  if (config.db.connectionString) {
    const url = new URL(config.db.connectionString);
    return {
      host: url.hostname.toLowerCase(),
      database: decodeURIComponent(url.pathname.replace(/^\//, '')).toLowerCase(),
    };
  }
  return {
    host: String(config.db.host || '').toLowerCase(),
    database: String(config.db.database || '').toLowerCase(),
  };
}

export function assertBootstrapConfiguredTarget(config) {
  const target = configuredDatabaseTarget(config);

  if (config.nodeEnv === 'production') {
    if (!isApprovedProductionDatabaseTarget(config.db.connectionString)) {
      throw new Error('Refusing bootstrap: configured database is not the approved production target.');
    }
    return target;
  }

  if (config.nodeEnv === 'test') {
    if (!config.db.connectionString || !target.database.endsWith('_test')) {
      throw new Error('Refusing bootstrap test: an explicit isolated *_test database is required.');
    }
    if (isApprovedProductionDatabaseTarget(config.db.connectionString)) {
      throw new Error('Refusing bootstrap test against the production database.');
    }
    return target;
  }

  if (!LOCAL_DATABASE_HOSTS.has(target.host)) {
    throw new Error('Refusing bootstrap outside production: only a local PostgreSQL target is allowed.');
  }
  return target;
}

async function assertConnectedTarget(client, config, target) {
  if (config.nodeEnv === 'production') {
    await assertProductionDatabaseIdentity(client, config.db.connectionString);
    return;
  }

  const { rows } = await client.query(`
    SELECT current_database() AS database_name,
           current_schema() AS current_schema
  `);
  if (
    rows[0]?.database_name?.toLowerCase() !== target.database ||
    rows[0]?.current_schema !== 'public'
  ) {
    throw new Error('Refusing bootstrap: live database identity does not match the configured target.');
  }
}

async function assertRequiredTables(client) {
  const requiredTables = [...REQUIRED_TABLES, 'schema_migrations'];
  const { rows } = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_type = 'BASE TABLE'
       AND table_name = ANY($1::text[])`,
    [requiredTables],
  );
  const present = new Set(rows.map((row) => row.table_name));
  const missing = requiredTables.filter((table) => !present.has(table));
  if (missing.length > 0) {
    throw new Error(`Bootstrap requires the migrated schema; missing tables: ${missing.join(', ')}.`);
  }
}

async function assertMigrationsApplied(client) {
  const expected = await Promise.all(
    REQUIRED_MIGRATIONS.map(async (filename) => {
      const sql = await fs.readFile(path.join(MIGRATIONS_DIR, filename), 'utf8');
      return {
        filename,
        checksum: crypto.createHash('sha256').update(sql, 'utf8').digest('hex'),
      };
    }),
  );
  const { rows } = await client.query(
    `SELECT filename, checksum
     FROM public.schema_migrations
     WHERE filename = ANY($1::text[])`,
    [REQUIRED_MIGRATIONS],
  );
  const applied = new Map(rows.map((row) => [row.filename, row.checksum]));
  const incomplete = expected.filter((migration) => applied.get(migration.filename) !== migration.checksum);
  if (incomplete.length > 0) {
    throw new Error(
      `Bootstrap refused: required migrations are pending or drifted: ${incomplete.map((row) => row.filename).join(', ')}.`,
    );
  }
}

async function assertNoUnexpectedBootstrapData(client) {
  const { rows } = await client.query(`
    SELECT
      (SELECT COUNT(*)::int FROM public.users) AS users,
      (SELECT COUNT(*)::int FROM public.company_memberships) AS memberships,
      (SELECT COUNT(*)::int FROM public.companies) AS companies,
      (SELECT COUNT(*)::int FROM public.roles) AS roles,
      (SELECT COUNT(*)::int FROM public.role_permissions) AS role_permissions
  `);
  const counts = rows[0];
  if (Object.values(counts).some((count) => count !== 0)) {
    throw new Error('Bootstrap refused: existing users, companies, roles, memberships, or role assignments were found.');
  }
}

function assertPermissionCatalogMatches(rows) {
  if (rows.length === 0) return false;
  if (rows.length !== PERMISSION_CATALOG.length) {
    throw new Error('Bootstrap refused: the existing permission catalog is partial or contains unexpected entries.');
  }

  const existing = new Map(rows.map((row) => [row.code, row]));
  for (const permission of PERMISSION_CATALOG) {
    const row = existing.get(permission.code);
    if (
      !row ||
      row.module !== permission.module ||
      row.action !== permission.action ||
      row.description !== permission.description
    ) {
      throw new Error('Bootstrap refused: the existing permission catalog differs from the approved catalog.');
    }
  }
  return true;
}

async function loadPermissionCatalog(client) {
  const current = await client.query(
    `SELECT code, module, action, description
     FROM public.permissions
     ORDER BY code`,
  );
  const alreadyPresent = assertPermissionCatalogMatches(current.rows);

  if (!alreadyPresent) {
    const values = [];
    const tuples = PERMISSION_CATALOG.map((permission, index) => {
      const first = index * 4 + 1;
      values.push(permission.code, permission.module, permission.action, permission.description);
      return `($${first}, $${first + 1}, $${first + 2}, $${first + 3})`;
    });
    await client.query(
      `INSERT INTO public.permissions (code, module, action, description)
       VALUES ${tuples.join(', ')}
       ON CONFLICT (code) DO NOTHING`,
      values,
    );
  }

  const verified = await client.query(
    `SELECT code, module, action, description
     FROM public.permissions
     ORDER BY code`,
  );
  assertPermissionCatalogMatches(verified.rows);
}

export async function bootstrapAdmin({
  databasePool = pool,
  config = env,
  input = process.env,
} = {}) {
  const target = assertBootstrapConfiguredTarget(config);
  const { admin, company } = readBootstrapInputs(input);
  const passwordHash = await bcrypt.hash(admin.password, 12);
  const client = await databasePool.connect();
  let transactionStarted = false;

  try {
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    transactionStarted = true;
    await assertConnectedTarget(client, config, target);
    await client.query('SELECT pg_advisory_xact_lock($1)', [BOOTSTRAP_LOCK_ID]);
    await client.query(`
      LOCK TABLE public.permissions,
                 public.companies,
                 public.roles,
                 public.role_permissions,
                 public.users,
                 public.company_memberships
      IN SHARE ROW EXCLUSIVE MODE
    `);
    await assertRequiredTables(client);
    await assertMigrationsApplied(client);
    await assertNoUnexpectedBootstrapData(client);
    await loadPermissionCatalog(client);

    const { rows: companyRows } = await client.query(
      `INSERT INTO public.companies
         (name, slug, legal_name, tax_id, email, phone, address,
          currency_code, default_tax_rate, timezone, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE)
       RETURNING id`,
      [
        company.name,
        company.slug,
        company.legalName,
        company.taxId,
        company.email,
        company.phone,
        company.address,
        company.currencyCode,
        company.defaultTaxRate,
        company.timezone,
      ],
    );
    const companyId = Number(companyRows[0].id);

    const { rows: roleRows } = await client.query(
      `INSERT INTO public.roles (company_id, name, slug, description, is_system)
       VALUES ($1, 'Super Admin', 'super_admin', 'Full access to all company permissions.', TRUE)
       RETURNING id`,
      [companyId],
    );
    const roleId = Number(roleRows[0].id);

    const permissionLinks = await client.query(
      `INSERT INTO public.role_permissions (role_id, permission_id)
       SELECT $1, p.id
       FROM public.permissions p
       WHERE p.code = ANY($2::text[])
       RETURNING permission_id`,
      [roleId, PERMISSION_CATALOG.map((permission) => permission.code)],
    );
    if (permissionLinks.rowCount !== PERMISSION_CATALOG.length) {
      throw new Error(`Bootstrap refused: expected ${PERMISSION_CATALOG.length} Super Admin permission links.`);
    }

    const { rows: userRows } = await client.query(
      `INSERT INTO public.users (full_name, email, password_hash, status, two_factor_enabled)
       VALUES ($1, $2, $3, 'active', FALSE)
       RETURNING id`,
      [admin.fullName, admin.email, passwordHash],
    );
    const userId = Number(userRows[0].id);

    const { rows: membershipRows } = await client.query(
      `INSERT INTO public.company_memberships (user_id, company_id, role_id, status)
       VALUES ($1, $2, $3, 'active')
       RETURNING id`,
      [userId, companyId, roleId],
    );
    const membershipId = Number(membershipRows[0].id);

    const { rows: linkCountRows } = await client.query(
      `SELECT COUNT(DISTINCT rp.permission_id)::int AS permission_count
       FROM public.role_permissions rp
       JOIN public.permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = $1
         AND p.code = ANY($2::text[])`,
      [roleId, PERMISSION_CATALOG.map((permission) => permission.code)],
    );
    const permissionCount = linkCountRows[0]?.permission_count;
    if (permissionCount !== PERMISSION_CATALOG.length) {
      throw new Error(`Bootstrap refused: Super Admin has ${permissionCount} of ${PERMISSION_CATALOG.length} permissions.`);
    }

    await client.query('COMMIT');
    transactionStarted = false;
    return { userId, companyId, roleId, membershipId, permissionCount };
  } catch (error) {
    if (transactionStarted) await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  bootstrapAdmin()
    .then(({ permissionCount }) => {
      console.log(`Admin bootstrap completed with ${permissionCount} Super Admin permissions.`);
    })
    .catch((error) => {
      console.error(`Admin bootstrap failed: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closePool().catch(() => {});
    });
}
