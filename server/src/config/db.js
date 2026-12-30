import pg from 'pg';
import env from './env.js';

const { Pool } = pg;
const databaseSsl =
  env.db.ssl ||
  env.nodeEnv === 'production' ||
  /[?&]sslmode=(?:require|verify-ca|verify-full)(?:&|$)/i.test(env.db.connectionString)
    ? { rejectUnauthorized: true }
    : false;

const poolConfig = env.db.connectionString
  ? {
      connectionString: env.db.connectionString,
      ssl: databaseSsl,
    }
  : {
      host: env.db.host,
      port: env.db.port,
      database: env.db.database,
      user: env.db.user,
      password: env.db.password,
      ssl: databaseSsl,
    };

export const pool = new Pool({
  ...poolConfig,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

/**
 * Execute a parameterized native SQL query against the shared pool.
 * @param {string} text - Parameterized SQL statement ($1, $2, ...)
 * @param {Array} [params=[]] - Bound query parameters
 */
export async function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Run multiple parameterized SQL statements inside an ACID transaction.
 * Automatically commits on success and rolls back on error.
 * @param {(client: import('pg').PoolClient) => Promise<any>} callback
 */
export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Probe PostgreSQL connectivity without throwing on startup/health checks.
 */
export async function checkDatabaseConnection() {
  try {
    const result = await pool.query('SELECT NOW() AS server_time');
    return {
      connected: true,
      serverTime: result.rows[0]?.server_time || null,
    };
  } catch (error) {
    return {
      connected: false,
      error: error.message,
    };
  }
}

export async function closePool() {
  await pool.end();
}
