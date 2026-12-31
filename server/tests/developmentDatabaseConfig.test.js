import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadConfig(overrides) {
  const source = `
    import env from './src/config/env.js';
    process.stdout.write(JSON.stringify({
      nodeEnv: env.nodeEnv,
      host: env.db.host,
      database: env.db.database,
      hasConnectionString: Boolean(env.db.connectionString),
    }));
  `;
  return spawnSync(process.execPath, ['--input-type=module', '-e', source], {
    cwd: serverDir,
    encoding: 'utf8',
    env: {
      ...process.env,
      NODE_ENV: 'development',
      DATABASE_URL: '',
      DB_HOST: '127.0.0.1',
      DB_PORT: '5432',
      DB_NAME: 'bizflow_erp',
      DB_USER: 'postgres',
      DB_PASSWORD: 'local-test-password',
      DB_SSL: 'false',
      ...overrides,
    },
  });
}

describe('development database configuration', () => {
  it('ignores DATABASE_URL and selects the loopback database settings', () => {
    const result = loadConfig({
      DATABASE_URL: 'postgresql://ignored:placeholder@db.example/neondb',
    });

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      nodeEnv: 'development',
      host: '127.0.0.1',
      database: 'bizflow_erp',
      hasConnectionString: false,
    });
  });

  it('rejects a non-loopback DB_HOST in development', () => {
    const result = loadConfig({ DB_HOST: 'db.example' });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /remote databases are not allowed/);
  });

  it('continues to use DATABASE_URL in production', () => {
    const result = loadConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://prod-user:placeholder@db.example/neondb',
      DB_HOST: 'localhost',
      JWT_SECRET: 'a-local-test-secret-that-is-long-enough-for-production',
      CLIENT_URL: 'https://erp.example.test',
    });

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      nodeEnv: 'production',
      host: 'localhost',
      database: 'bizflow_erp',
      hasConnectionString: true,
    });
  });
});
