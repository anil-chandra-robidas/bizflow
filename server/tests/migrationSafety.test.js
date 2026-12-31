import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertProductionDatabaseIdentity,
  requireProductionMigrationOptIn,
} from '../src/db/migrationSafety.js';

const productionUrl =
  'postgresql://neondb_owner:unused@ep-damp-hall-botsg5py-pooler.c-11.us-east-2.aws.neon.tech/neondb?sslmode=require';

function makeClient({
  identity = {
    database_name: 'neondb',
    database_user: 'neondb_owner',
    current_schema: 'public',
    search_path: '"$user", public',
  },
  encrypted = true,
  ledgerExists = false,
  emptyState = {
    schema_count: 1,
    relation_count: 0,
    routine_count: 0,
    type_count: 0,
    event_trigger_count: 0,
  },
} = {}) {
  const statements = [];
  return {
    statements,
    connection: { stream: { encrypted } },
    async query(sql) {
      statements.push(sql);
      if (sql.includes('current_database()')) return { rows: [identity] };
      if (sql.includes('ledger_exists')) return { rows: [{ ledger_exists: ledgerExists }] };
      if (sql.includes('ledger_table')) {
        return {
          rows: [
            {
              ledger_table: 100,
              ledger_identity_sequence: 101,
            },
          ],
        };
      }
      if (sql.includes('SELECT filename FROM public.schema_migrations')) {
        return { rows: ledgerExists ? [{ filename: '001_initial_schema.sql' }] : [] };
      }
      if (sql.includes('schema_count')) return { rows: [emptyState] };
      throw new Error('Unexpected query in migration safety test.');
    },
  };
}

test('the configured production target requires explicit opt-in, including in development mode', () => {
  assert.throws(
    () =>
      requireProductionMigrationOptIn({
        connectionString: productionUrl,
        nodeEnv: 'development',
        forceProduction: false,
        allowProductionMigration: undefined,
      }),
    /without --force-production/,
  );

  assert.equal(
    requireProductionMigrationOptIn({
      connectionString: productionUrl,
      nodeEnv: 'development',
      forceProduction: true,
      allowProductionMigration: undefined,
    }),
    true,
  );
});

test('production opt-in rejects a target that is not the approved production target', () => {
  assert.throws(
    () =>
      requireProductionMigrationOptIn({
        connectionString: productionUrl.replace('/neondb?', '/otherdb?'),
        nodeEnv: 'development',
        forceProduction: true,
        allowProductionMigration: undefined,
      }),
    /does not match the approved production target/,
  );
});

test('remote targets require explicit opt-in and are rejected unless they are the approved production target', () => {
  const stagingUrl = productionUrl.replace(
    'ep-damp-hall-botsg5py-pooler.c-11.us-east-2.aws.neon.tech',
    'ep-staging-pooler.c-11.us-east-2.aws.neon.tech',
  );
  assert.throws(
    () =>
      requireProductionMigrationOptIn({
        connectionString: stagingUrl,
        nodeEnv: 'development',
        forceProduction: false,
        allowProductionMigration: undefined,
      }),
    /without --force-production/,
  );
  assert.throws(
    () =>
      requireProductionMigrationOptIn({
        connectionString: stagingUrl,
        nodeEnv: 'development',
        forceProduction: true,
        allowProductionMigration: undefined,
      }),
    /does not match the approved production target/,
  );
});

test('a local development target does not require production opt-in', () => {
  assert.equal(
    requireProductionMigrationOptIn({
      connectionString: 'postgresql://postgres:local@localhost:5432/bizflow_erp',
      fallbackHost: 'localhost',
      nodeEnv: 'development',
      forceProduction: false,
      allowProductionMigration: undefined,
    }),
    false,
  );
});

test('live production identity must match database, role, schema, search path, and TLS', async () => {
  await assertProductionDatabaseIdentity(makeClient(), productionUrl);

  for (const [field, value] of [
    ['database_name', 'otherdb'],
    ['database_user', 'otherrole'],
    ['current_schema', 'other_schema'],
    ['search_path', 'other_schema, public'],
  ]) {
    const client = makeClient({
      identity: {
        database_name: 'neondb',
        database_user: 'neondb_owner',
        current_schema: 'public',
        search_path: '"$user", public',
        [field]: value,
      },
    });
    await assert.rejects(assertProductionDatabaseIdentity(client, productionUrl), /identity or schema/);
  }

  await assert.rejects(
    assertProductionDatabaseIdentity(makeClient({ encrypted: false }), productionUrl),
    /not encrypted/,
  );
});

test('a fresh production target must have no untracked objects before ledger creation', async () => {
  await assertProductionDatabaseIdentity(makeClient(), productionUrl);

  for (const field of ['schema_count', 'relation_count', 'routine_count', 'type_count', 'event_trigger_count']) {
    const state = {
      schema_count: 1,
      relation_count: 0,
      routine_count: 0,
      type_count: 0,
      event_trigger_count: 0,
      [field]: field === 'schema_count' ? 2 : 1,
    };
    await assert.rejects(
      assertProductionDatabaseIdentity(makeClient({ emptyState: state }), productionUrl),
      /ledger is absent but the target contains pre-existing/,
    );
  }
});

test('an existing migration ledger is left for the runner checksum checks', async () => {
  const client = makeClient({ ledgerExists: true });
  await assertProductionDatabaseIdentity(client, productionUrl);
  assert.equal(client.statements.some((sql) => sql.includes('schema_count')), false);
});
