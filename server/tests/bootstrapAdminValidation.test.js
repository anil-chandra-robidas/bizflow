import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PERMISSION_CATALOG } from '../src/db/permissionCatalog.js';
import {
  assertBootstrapConfiguredTarget,
  readBootstrapInputs,
} from '../src/db/bootstrapAdmin.js';

function validInput(overrides = {}) {
  return {
    BOOTSTRAP_ADMIN_EMAIL: ' OWNER@EXAMPLE.COM ',
    BOOTSTRAP_ADMIN_PASSWORD: 'bootstrap-password-for-tests',
    BOOTSTRAP_ADMIN_NAME: 'Test Owner',
    BOOTSTRAP_COMPANY_NAME: 'Test Company',
    BOOTSTRAP_COMPANY_SLUG: 'test-company',
    BOOTSTRAP_COMPANY_CURRENCY_CODE: 'usd',
    BOOTSTRAP_COMPANY_TIMEZONE: 'UTC',
    BOOTSTRAP_COMPANY_DEFAULT_TAX_RATE: '5.25',
    ...overrides,
  };
}

describe('production bootstrap validation', () => {
  it('contains the complete unique 45-permission catalog', () => {
    assert.equal(PERMISSION_CATALOG.length, 45);
    assert.equal(new Set(PERMISSION_CATALOG.map((permission) => permission.code)).size, 45);
    assert.ok(PERMISSION_CATALOG.every(({ code, module, action, description }) =>
      code && module && action && description,
    ));
  });

  it('matches the catalog already used by the development seed', async () => {
    const seedPath = fileURLToPath(new URL('../../database/seeds/seed.sql', import.meta.url));
    const seedSql = await readFile(seedPath, 'utf8');
    const catalogSection = seedSql.split('-- 2. Demo Company')[0];
    const seedCatalog = [
      ...catalogSection.matchAll(
        /\(\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*\)/g,
      ),
    ].map((match) => match.slice(1, 5));

    assert.deepEqual(
      PERMISSION_CATALOG.map(({ code, module, action, description }) => [
        code,
        module,
        action,
        description,
      ]),
      seedCatalog,
    );
  });

  it('normalizes the owner email and validates company inputs', () => {
    const { admin, company } = readBootstrapInputs(validInput());

    assert.equal(admin.email, 'owner@example.com');
    assert.equal(company.slug, 'test-company');
    assert.equal(company.currencyCode, 'USD');
    assert.equal(company.defaultTaxRate, '5.25');
    assert.equal(company.timezone, 'UTC');
  });

  it('rejects demo identity, short or oversized passwords, and invalid company settings', () => {
    const rejectedInputs = [
      validInput({ BOOTSTRAP_ADMIN_EMAIL: 'demo@bizflow-demo.local' }),
      validInput({ BOOTSTRAP_ADMIN_PASSWORD: 'short' }),
      validInput({ BOOTSTRAP_ADMIN_PASSWORD: 'x'.repeat(73) }),
      validInput({ BOOTSTRAP_COMPANY_SLUG: 'Invalid Slug' }),
      validInput({ BOOTSTRAP_COMPANY_CURRENCY_CODE: 'US' }),
      validInput({ BOOTSTRAP_COMPANY_TIMEZONE: 'Mars/Olympus' }),
      validInput({ BOOTSTRAP_COMPANY_DEFAULT_TAX_RATE: '100.01' }),
    ];

    for (const input of rejectedInputs) {
      assert.throws(() => readBootstrapInputs(input));
    }
  });

  it('refuses remote non-production and non-isolated test targets', () => {
    assert.throws(
      () =>
        assertBootstrapConfiguredTarget({
          nodeEnv: 'development',
          db: {
            connectionString: 'postgresql://db.example.com:5432/bizflow',
            host: 'db.example.com',
            database: 'bizflow',
          },
        }),
      /only a local PostgreSQL target/i,
    );

    assert.throws(
      () =>
        assertBootstrapConfiguredTarget({
          nodeEnv: 'test',
          db: {
            connectionString: 'postgresql://localhost:5432/neondb',
            host: 'localhost',
            database: 'neondb',
          },
        }),
      /isolated \*_test database/i,
    );
  });
});
