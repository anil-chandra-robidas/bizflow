import pg from 'pg';

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'test';
}
const testUrl = process.env.TEST_DATABASE_URL || '';
if (process.env.NODE_ENV !== 'test') {
  throw new Error('Integration tests require NODE_ENV=test.');
}
if (!testUrl) {
  throw new Error('Integration tests require TEST_DATABASE_URL; development database execution is blocked.');
}

let databaseName;
try {
  const url = new URL(testUrl);
  databaseName = decodeURIComponent(url.pathname.replace(/^\//, '')).toLowerCase();
} catch {
  throw new Error('TEST_DATABASE_URL is not a valid PostgreSQL URL.');
}

if (!databaseName.endsWith('_test') || databaseName === 'bizflow_erp') {
  throw new Error(`Refusing test execution against database "${databaseName}". Use an isolated *_test database.`);
}

process.env.DATABASE_URL = testUrl;
process.env.DB_NAME = databaseName;

const pool = new pg.Pool({ connectionString: testUrl });
const { rows } = await pool.query('SELECT current_database() AS database_name');
await pool.end();
const connectedName = String(rows[0]?.database_name || '').toLowerCase();
if (connectedName !== databaseName || connectedName === 'bizflow_erp') {
  throw new Error(`Test database identity guard failed: connected to "${connectedName}".`);
}
console.log(`[test-db] isolated database: ${connectedName}`);
