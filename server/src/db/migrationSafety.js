const PRODUCTION_DATABASE_TARGET = Object.freeze({
  host: 'ep-damp-hall-botsg5py-pooler.c-11.us-east-2.aws.neon.tech',
  database: 'neondb',
  user: 'neondb_owner',
});
const LOCAL_DATABASE_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function readDatabaseTarget(connectionString) {
  if (!connectionString) return null;

  try {
    const url = new URL(connectionString);
    return {
      host: url.hostname,
      database: decodeURIComponent(url.pathname.replace(/^\//, '')),
      user: decodeURIComponent(url.username),
    };
  } catch {
    return null;
  }
}

function isProductionTarget(connectionString) {
  const target = readDatabaseTarget(connectionString);
  return Boolean(
    target &&
      target.host === PRODUCTION_DATABASE_TARGET.host &&
      target.database === PRODUCTION_DATABASE_TARGET.database &&
      target.user === PRODUCTION_DATABASE_TARGET.user,
  );
}

export function isApprovedProductionDatabaseTarget(connectionString) {
  return isProductionTarget(connectionString);
}

function isRemoteTarget(connectionString, fallbackHost) {
  const target = readDatabaseTarget(connectionString);
  const host = target?.host ?? fallbackHost;
  return Boolean(host && !LOCAL_DATABASE_HOSTS.has(host.toLowerCase()));
}

export function requireProductionMigrationOptIn({
  connectionString,
  fallbackHost,
  nodeEnv,
  forceProduction,
  allowProductionMigration,
}) {
  const expectedTarget = isProductionTarget(connectionString);
  const protectedRun =
    nodeEnv === 'production' ||
    isRemoteTarget(connectionString, fallbackHost) ||
    forceProduction;

  if (!protectedRun) return false;

  if (!forceProduction && allowProductionMigration !== 'true') {
    throw new Error(
      'Refusing to execute migrations against a remote/production target without --force-production or ALLOW_PRODUCTION_MIGRATION=true.',
    );
  }

  if (!expectedTarget) {
    throw new Error('Refusing production migration: DATABASE_URL does not match the approved production target.');
  }

  return true;
}

export async function assertProductionDatabaseIdentity(client, connectionString) {
  if (!isProductionTarget(connectionString)) {
    throw new Error('Refusing production migration: configured database target is not the approved production target.');
  }

  const { rows: identityRows } = await client.query(`
    SELECT current_database() AS database_name,
           current_user AS database_user,
           current_schema() AS current_schema,
           current_setting('search_path') AS search_path
  `);
  const identity = identityRows[0];

  if (
    identity?.database_name !== PRODUCTION_DATABASE_TARGET.database ||
    identity?.database_user !== PRODUCTION_DATABASE_TARGET.user ||
    identity?.current_schema !== 'public' ||
    identity?.search_path !== '"$user", public'
  ) {
    throw new Error('Refusing production migration: connected database identity or schema does not match the approved target.');
  }

  if (client.connection?.stream?.encrypted !== true) {
    throw new Error('Refusing production migration: PostgreSQL connection is not encrypted.');
  }

  const { rows: ledgerRows } = await client.query(`
    SELECT to_regclass('public.schema_migrations') IS NOT NULL AS ledger_exists
  `);

  const ledgerExists = ledgerRows[0]?.ledger_exists === true;
  let ledgerIdentitySequence = null;
  let ledgerTable = null;
  if (ledgerExists) {
    const { rows } = await client.query(`
      SELECT 'public.schema_migrations'::regclass::oid AS ledger_table,
             pg_get_serial_sequence('public.schema_migrations', 'id')::regclass::oid
               AS ledger_identity_sequence
    `);
    ledgerTable = rows[0]?.ledger_table ?? null;
    ledgerIdentitySequence = rows[0]?.ledger_identity_sequence ?? null;

    const { rows: appliedRows } = await client.query(
      'SELECT filename FROM public.schema_migrations ORDER BY filename',
    );
    if (appliedRows.length > 0) return;
  }

  const { rows: stateRows } = await client.query(`
    SELECT
      (SELECT count(*)::int
       FROM pg_catalog.pg_namespace
       WHERE nspname <> 'information_schema'
         AND nspname NOT LIKE 'pg_%') AS schema_count,
      (SELECT count(*)::int
       FROM pg_catalog.pg_class c
       JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname <> 'information_schema'
         AND n.nspname NOT LIKE 'pg_%'
         AND c.relkind IN ('r', 'p', 'S', 'v', 'm', 'f')
         AND c.oid <> COALESCE($1::oid, 0)
         AND c.oid <> COALESCE($2::oid, 0)) AS relation_count,
      (SELECT count(*)::int
       FROM pg_catalog.pg_proc p
       JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname <> 'information_schema'
         AND n.nspname NOT LIKE 'pg_%') AS routine_count,
      (SELECT count(*)::int
       FROM pg_catalog.pg_type t
       JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
       WHERE n.nspname <> 'information_schema'
         AND n.nspname NOT LIKE 'pg_%'
         AND t.typrelid = 0
         AND t.typname NOT LIKE '\\_%') AS type_count,
      (SELECT count(*)::int FROM pg_catalog.pg_event_trigger) AS event_trigger_count
  `, [ledgerTable, ledgerIdentitySequence]);
  const state = stateRows[0];

  if (
    state?.schema_count !== 1 ||
    state?.relation_count !== 0 ||
    state?.routine_count !== 0 ||
    state?.type_count !== 0 ||
    state?.event_trigger_count !== 0
  ) {
    throw new Error(
      'Refusing production migration: migration ledger is absent but the target contains pre-existing non-system objects.',
    );
  }
}
