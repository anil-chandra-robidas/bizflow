import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import env from '../config/env.js';
import { closePool, pool } from '../config/db.js';
import { formatPgError, REQUIRED_TABLES } from './schemaConstants.js';
import {
  assertProductionDatabaseIdentity,
  requireProductionMigrationOptIn,
} from './migrationSafety.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.resolve(__dirname, '../../../database/migrations');
const ADVISORY_LOCK_ID = 84920173;

function computeSha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

async function loadMigrationFiles() {
  const entries = await fs.readdir(MIGRATIONS_DIR, { withFileTypes: true });
  const sqlFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const migrations = [];
  for (const filename of sqlFiles) {
    const filePath = path.join(MIGRATIONS_DIR, filename);
    const sql = await fs.readFile(filePath, 'utf8');
    migrations.push({
      filename,
      filePath,
      sql,
      checksum: computeSha256(sql),
    });
  }
  return migrations;
}

function validateMigrationFilesOffline(migrations) {
  const errors = [];
  if (migrations.length === 0) {
    errors.push(`No .sql migration files found in ${MIGRATIONS_DIR}`);
    return errors;
  }

  for (const migration of migrations) {
    if (!/^\d{3}_[a-z0-9_]+\.sql$/.test(migration.filename)) {
      errors.push(`Invalid migration filename "${migration.filename}" (expected NNN_snake_case.sql)`);
    }
    if (!migration.sql.trim()) {
      errors.push(`Migration "${migration.filename}" is empty`);
    }
    if (/^\s*(BEGIN|COMMIT|ROLLBACK)\s*;/im.test(migration.sql)) {
      errors.push(
        `Migration "${migration.filename}" contains explicit transaction control (BEGIN/COMMIT/ROLLBACK); the runner manages transactions automatically`,
      );
    }
  }

  const initial = migrations.find((m) => m.filename === '001_initial_schema.sql');
  if (!initial) {
    errors.push('Missing required initial migration "001_initial_schema.sql"');
  } else {
    const tableMatches = [...initial.sql.matchAll(/CREATE\s+TABLE\s+([a-z_][a-z0-9_]*)\s*\(/gi)];
    const declaredTables = tableMatches.map((m) => m[1].toLowerCase());
    const missing = REQUIRED_TABLES.filter((t) => !declaredTables.includes(t));
    const extra = declaredTables.filter((t) => !REQUIRED_TABLES.includes(t));

    if (missing.length > 0) {
      errors.push(`001_initial_schema.sql is missing required tables: ${missing.join(', ')}`);
    }
    if (extra.length > 0) {
      errors.push(`001_initial_schema.sql declares unexpected tables outside V1 scope: ${extra.join(', ')}`);
    }
  }

  return errors;
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
        id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        filename     VARCHAR(255) NOT NULL UNIQUE,
        checksum     VARCHAR(64) NOT NULL,
        execution_ms INTEGER NOT NULL CHECK (execution_ms >= 0),
        applied_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function validateSchemaInDatabase(client) {
  const { rows } = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_type = 'BASE TABLE'
       AND table_name = ANY($1::text[])
     ORDER BY table_name ASC`,
    [REQUIRED_TABLES],
  );

  const present = new Set(rows.map((r) => r.table_name));
  const missing = REQUIRED_TABLES.filter((table) => !present.has(table));

  if (missing.length > 0) {
    throw new Error(`Schema validation failed. Missing tables in public schema: ${missing.join(', ')}`);
  }

  return rows.length;
}

async function validatePurchaseReceiptEventsTable(client) {
  const { rows } = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name = 'purchase_receipt_events'
       AND table_type = 'BASE TABLE'`,
  );
  if (rows.length !== 1) {
    throw new Error('Schema validation failed: purchase_receipt_events table is missing.');
  }
}

async function validatePurchasePaymentEventsTable(client) {
  const { rows } = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name = 'purchase_payment_events'
       AND table_type = 'BASE TABLE'`,
  );
  if (rows.length !== 1) {
    throw new Error('Schema validation failed: purchase_payment_events table is missing.');
  }
}

async function validateFinancialWriteEventsTable(client) {
  const { rows } = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name = 'financial_write_events'
       AND table_type = 'BASE TABLE'`,
  );
  if (rows.length !== 1) {
    throw new Error('Schema validation failed: financial_write_events table is missing.');
  }
}

async function printStatus(migrations) {
  const client = await pool.connect();
  try {
    const regCheck = await client.query("SELECT to_regclass('public.schema_migrations') AS table_ref");
    const appliedMap = new Map();

    if (regCheck.rows[0]?.table_ref) {
      const { rows } = await client.query(
        'SELECT filename, checksum, execution_ms, applied_at FROM schema_migrations ORDER BY filename ASC',
      );
      for (const row of rows) {
        appliedMap.set(row.filename, row);
      }
    }

    console.log('BizFlow Migration Status:');
    for (const migration of migrations) {
      const record = appliedMap.get(migration.filename);
      if (!record) {
        console.log(`  [PENDING]  ${migration.filename}`);
      } else if (record.checksum !== migration.checksum) {
        console.log(`  [DRIFT!]   ${migration.filename} (checksum mismatch; applied ${record.applied_at.toISOString()})`);
      } else {
        console.log(`  [APPLIED]  ${migration.filename} (${record.execution_ms}ms, ${record.applied_at.toISOString()})`);
      }
    }
  } finally {
    client.release();
  }
}

async function applyMigrations(migrations, { forceProduction }) {
  const verifyProductionTarget = requireProductionMigrationOptIn({
    connectionString: env.db.connectionString,
    fallbackHost: env.db.host,
    nodeEnv: env.nodeEnv,
    forceProduction,
    allowProductionMigration: process.env.ALLOW_PRODUCTION_MIGRATION,
  });

  const offlineErrors = validateMigrationFilesOffline(migrations);
  if (offlineErrors.length > 0) {
    throw new Error(`Pre-flight migration validation failed:\n- ${offlineErrors.join('\n- ')}`);
  }

  const client = await pool.connect();
  let lockAcquired = false;

  try {
    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_ID]);
    lockAcquired = true;

    if (verifyProductionTarget) {
      await assertProductionDatabaseIdentity(client, env.db.connectionString);
    }

    await ensureMigrationsTable(client);

    const { rows: appliedRows } = await client.query(
      'SELECT filename, checksum FROM schema_migrations ORDER BY filename ASC',
    );
    const appliedMap = new Map(appliedRows.map((r) => [r.filename, r.checksum]));

    for (const migration of migrations) {
      const existingChecksum = appliedMap.get(migration.filename);
      if (existingChecksum) {
        if (existingChecksum !== migration.checksum) {
          throw new Error(
            `Checksum mismatch for already-applied migration "${migration.filename}". Never edit applied migrations; create a new forward migration instead.`,
          );
        }
        continue;
      }

      console.log(`Applying migration: ${migration.filename}...`);
      const startedAt = Date.now();

      try {
        await client.query('BEGIN');
        await client.query(migration.sql);
        const executionMs = Date.now() - startedAt;
        if (migration.filename === '002_purchase_receipt_events.sql') {
          await validatePurchaseReceiptEventsTable(client);
        }
        if (migration.filename === '003_purchase_payment_events.sql') {
          await validatePurchasePaymentEventsTable(client);
        }
        if (migration.filename === '004_financial_write_events.sql') {
          await validateFinancialWriteEventsTable(client);
        }

        await client.query(
          'INSERT INTO schema_migrations (filename, checksum, execution_ms) VALUES ($1, $2, $3)',
          [migration.filename, migration.checksum, executionMs],
        );

        const verifiedCount = await validateSchemaInDatabase(client);
        await client.query('COMMIT');
        console.log(
          `Applied ${migration.filename} in ${executionMs}ms (verified ${verifiedCount}/${REQUIRED_TABLES.length} required tables).`,
        );
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw new Error(`Migration "${migration.filename}" rolled back: ${formatPgError(err)}`);
      }
    }

    const totalPending = migrations.filter((m) => !appliedMap.has(m.filename)).length;
    if (totalPending === 0) {
      const verifiedCount = await validateSchemaInDatabase(client);
      console.log(`Database is up to date (${verifiedCount}/${REQUIRED_TABLES.length} required tables verified).`);
    }
  } finally {
    if (lockAcquired) {
      await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_ID]).catch(() => {});
    }
    client.release();
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const isValidateOnly = args.has('--validate');
  const isStatusOnly = args.has('--status');
  const forceProduction = args.has('--force-production');

  const migrations = await loadMigrationFiles();

  if (isValidateOnly) {
    const errors = validateMigrationFilesOffline(migrations);
    if (errors.length > 0) {
      console.error('Migration validation FAILED:');
      for (const err of errors) {
        console.error(`  - ${err}`);
      }
      process.exitCode = 1;
      return;
    }
    console.log(
      `Migration validation PASSED (${migrations.length} file(s), ${REQUIRED_TABLES.length}/${REQUIRED_TABLES.length} required tables verified in 001_initial_schema.sql).`,
    );
    return;
  }

  if (isStatusOnly) {
    await printStatus(migrations);
    return;
  }

  await applyMigrations(migrations, { forceProduction });
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  main()
    .catch((error) => {
      console.error(`Migration error: ${formatPgError(error)}`);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closePool().catch(() => {});
    });
}
