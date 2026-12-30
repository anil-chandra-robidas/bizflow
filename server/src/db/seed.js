import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import env from '../config/env.js';
import { closePool, pool } from '../config/db.js';
import { formatPgError, REQUIRED_TABLES } from './schemaConstants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEED_FILE_PATH = path.resolve(__dirname, '../../../database/seeds/seed.sql');

/**
 * Strip outer BEGIN; and COMMIT; statements from seed.sql so the Node.js
 * runner controls transaction boundaries explicitly while keeping seed.sql
 * directly runnable via psql.
 */
function stripOuterTransaction(sql) {
  return sql
    .replace(/^\s*(?:--[^\r\n]*\r?\n|\s)*BEGIN\s*;\s*/i, '')
    .replace(/\s*COMMIT\s*;\s*(?:--[^\r\n]*\r?\n|\s)*$/i, '');
}

async function verifySchemaReady(client) {
  const { rows } = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_type = 'BASE TABLE'
       AND table_name = ANY($1::text[])`,
    [REQUIRED_TABLES],
  );

  const present = new Set(rows.map((r) => r.table_name));
  const missing = REQUIRED_TABLES.filter((table) => !present.has(table));

  if (missing.length > 0) {
    throw new Error(
      `Cannot seed database before schema is migrated. Missing table(s): ${missing.join(', ')}. Run "npm run db:migrate" first.`,
    );
  }
}

async function printSeedSummary(client) {
  const { rows } = await client.query(`
    SELECT 'permissions' AS table_name, COUNT(*)::int AS row_count FROM permissions
    UNION ALL SELECT 'companies', COUNT(*)::int FROM companies
    UNION ALL SELECT 'roles', COUNT(*)::int FROM roles
    UNION ALL SELECT 'users', COUNT(*)::int FROM users
    UNION ALL SELECT 'company_memberships', COUNT(*)::int FROM company_memberships
    UNION ALL SELECT 'categories', COUNT(*)::int FROM categories
    UNION ALL SELECT 'products', COUNT(*)::int FROM products
    UNION ALL SELECT 'customers', COUNT(*)::int FROM customers
    UNION ALL SELECT 'suppliers', COUNT(*)::int FROM suppliers
    UNION ALL SELECT 'departments', COUNT(*)::int FROM departments
    UNION ALL SELECT 'employees', COUNT(*)::int FROM employees
    UNION ALL SELECT 'purchases', COUNT(*)::int FROM purchases
    UNION ALL SELECT 'sales', COUNT(*)::int FROM sales
    UNION ALL SELECT 'inventory_transactions', COUNT(*)::int FROM inventory_transactions
    UNION ALL SELECT 'payments', COUNT(*)::int FROM payments
    UNION ALL SELECT 'expenses', COUNT(*)::int FROM expenses
    UNION ALL SELECT 'income', COUNT(*)::int FROM income
    UNION ALL SELECT 'activity_logs', COUNT(*)::int FROM activity_logs
  `);

  console.log('Seed summary:');
  for (const row of rows) {
    console.log(`  - ${row.table_name}: ${row.row_count}`);
  }
}

async function runSeed({ validateOnly, forceProduction }) {
  const rawSql = await fs.readFile(SEED_FILE_PATH, 'utf8');
  if (!rawSql.trim()) {
    throw new Error(`Seed file "${SEED_FILE_PATH}" is empty`);
  }

  const transactionalSql = stripOuterTransaction(rawSql);
  if (!transactionalSql.trim()) {
    throw new Error(`Seed file "${SEED_FILE_PATH}" has no executable SQL statements`);
  }

  if (validateOnly) {
    console.log(`Seed validation PASSED (${SEED_FILE_PATH}).`);
    return;
  }

  if (
    env.nodeEnv === 'production' &&
    !forceProduction &&
    process.env.ALLOW_PRODUCTION_SEED !== 'true'
  ) {
    throw new Error(
      'Refusing to execute seed script automatically in NODE_ENV=production. Pass --force-production or set ALLOW_PRODUCTION_SEED=true.',
    );
  }

  const client = await pool.connect();
  try {
    await verifySchemaReady(client);

    const startedAt = Date.now();
    await client.query('BEGIN');
    await client.query(transactionalSql);
    await client.query('COMMIT');

    const elapsedMs = Date.now() - startedAt;
    console.log(`Seed completed successfully in ${elapsedMs}ms.`);
    await printSeedSummary(client);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const validateOnly = args.has('--validate');
  const forceProduction = args.has('--force-production');

  await runSeed({ validateOnly, forceProduction });
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  main()
    .catch((error) => {
      console.error(`Seed error: ${formatPgError(error)}`);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closePool().catch(() => {});
    });
}
