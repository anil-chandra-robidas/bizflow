# Neon Production Migration Recovery Plan

**Status:** Approved migration executed successfully on 2026-12-31. Post-migration catalog checks and Render health verification passed.  
**Target:** Neon `production` branch, `neondb`, role `neondb_owner`, through the configured US East 2 pooler.  
**Approval gate:** Explicit owner approval was received for the recorded run. Any future production write requires separate explicit approval.

## Preconditions

1. Reconfirm in Neon Console that the selected project/branch is the intended production branch. Check **Settings → Postgres → History window** and confirm its retention covers the migration and rollback decision window; the project's current plan and configured retention are not known from this investigation. Neon Instant Restore can restore a branch to a timestamp/LSN within that history window. A Console restore automatically creates a pre-restore backup branch, but the restore overwrites **all databases and schema on the selected branch**, temporarily interrupts connections, and discards changes after the chosen point. Treat it as a separately approved, branch-wide recovery action, not a migration rollback. A child branch is an isolated copy-on-write reference useful for testing/inspection; do not assume restoring production from that other branch is neutral, as it can change the production branch's parent/root status. See [Instant restore](https://neon.com/docs/postgres/backup-restore/branch-restore), [History window](https://neon.com/docs/postgres/backup-restore/history-window), and [branching](https://neon.com/docs/introduction/branching).
2. Stop if the target differs from the approved endpoint/database/role, if any relation exists in a non-system schema, if `companies` or `schema_migrations` exists, or if migration status is not all pending. Re-diagnose rather than adapting this plan silently.
3. Run the offline validator and read-only status check. Do not run seeding or backend tests against the production database.
4. The native pg configuration reads `server/.env`; an inherited `DATABASE_URL` takes precedence. The immediate preflight below captures the inherited value before importing `env.js`, rejects a mismatch without printing either URL, and checks both the sanitized URL target and PostgreSQL's live identity.
5. The current local environment is `NODE_ENV=development` and `CLIENT_URL` is not HTTPS. Do not change environment files or deployment variables for this plan. The migration runner now protects remote targets regardless of `NODE_ENV`; production opt-in and the in-run identity check are both required.
6. `--force-production` only supplies the explicit opt-in. It does not bypass the identity guard. The runner verifies the configured target and the live identity/TLS on the same `PoolClient`, under its advisory lock and before creating the ledger. A missing or empty ledger also requires an otherwise empty non-system schema. The separate preflight below remains defense in depth and additionally documents the expected target state.

## Preflight and execution commands

The commands and preflight below document the approved run sequence. The read-only preflight must pass immediately before a future first-time migration; after the successful migration recorded here, it will correctly fail its empty-schema condition and must not be rerun as an apply precondition.

```powershell
Set-Location 'D:\BizFlow\server'
$ErrorActionPreference = 'Stop'

npm run db:migrate:validate
npm run db:migrate:status
```

Review the output: validation must pass for four files; status must show all four pending. Then run this exact-target preflight:

```powershell
@'
import fs from 'node:fs';
import dotenv from 'dotenv';

const inheritedUrl = process.env.DATABASE_URL;
const fileUrl = dotenv.parse(fs.readFileSync('.env')).DATABASE_URL;
if (!fileUrl) throw new Error('Refusing: server/.env has no DATABASE_URL.');
if (inheritedUrl && inheritedUrl !== fileUrl) {
  throw new Error('Refusing: inherited DATABASE_URL differs from server/.env; values are intentionally not printed.');
}

const { default: env } = await import('./src/config/env.js');
const { pool, closePool } = await import('./src/config/db.js');
const url = new URL(env.db.connectionString);
const target = {
  host: url.hostname,
  database: url.pathname.replace(/^\//, ''),
  user: decodeURIComponent(url.username),
};
const expected = {
  host: 'ep-damp-hall-botsg5py-pooler.c-11.us-east-2.aws.neon.tech',
  database: 'neondb',
  user: 'neondb_owner',
};
const sameTarget = Object.keys(expected).every((key) => target[key] === expected[key]);

try {
  const identity = await pool.query(`
    SELECT current_database() AS database_name,
           current_user AS database_user,
           current_schema() AS current_schema,
           current_setting('search_path') AS search_path,
           current_setting('application_name') AS application_name
  `);
  const client = await pool.connect();
  let tlsEncrypted;
  try {
    tlsEncrypted = client.connection?.stream?.encrypted === true;
  } finally {
    client.release();
  }
  const relations = await pool.query(`
    SELECT n.nspname AS schema_name, c.relname AS relation_name, c.relkind
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname <> 'information_schema'
      AND n.nspname NOT LIKE 'pg_%'
      AND c.relkind IN ('r', 'p', 'S', 'v', 'm', 'f', 'i', 'I')
    ORDER BY n.nspname, c.relname
  `);
  const schemas = await pool.query(`
    SELECT nspname AS schema_name
    FROM pg_catalog.pg_namespace
    WHERE nspname <> 'information_schema'
      AND nspname NOT LIKE 'pg_%'
    ORDER BY nspname
  `);
  const routines = await pool.query(`
    SELECT p.proname
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname <> 'information_schema'
      AND n.nspname NOT LIKE 'pg_%'
    ORDER BY n.nspname, p.proname
  `);
  const types = await pool.query(`
    SELECT t.typname
    FROM pg_catalog.pg_type t
    JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname <> 'information_schema'
      AND n.nspname NOT LIKE 'pg_%'
      AND t.typrelid = 0
      AND t.typname NOT LIKE '\\_%'
    ORDER BY n.nspname, t.typname
  `);
  const eventTriggers = await pool.query(`
    SELECT evtname FROM pg_catalog.pg_event_trigger ORDER BY evtname
  `);
  const ledger = await pool.query(`
    SELECT to_regclass('public.schema_migrations')::text AS ledger,
           to_regclass('public.companies')::text AS companies,
           to_regclass('companies')::text AS companies_on_search_path
  `);
  const live = identity.rows[0];
  const safeState =
    sameTarget &&
    live.database_name === expected.database &&
    live.database_user === expected.user &&
    live.current_schema === 'public' &&
    live.search_path === '"$user", public' &&
    tlsEncrypted &&
    schemas.rowCount === 1 &&
    schemas.rows[0].schema_name === 'public' &&
    relations.rowCount === 0 &&
    routines.rowCount === 0 &&
    types.rowCount === 0 &&
    eventTriggers.rowCount === 0 &&
    ledger.rows[0].ledger === null &&
    ledger.rows[0].companies === null &&
    ledger.rows[0].companies_on_search_path === null;

  console.log(JSON.stringify({
    selectedTarget: target,
    inheritedUrlPresent: Boolean(inheritedUrl),
    inheritedUrlMatchesFile: Boolean(inheritedUrl && inheritedUrl === fileUrl),
    liveIdentity: live,
    tlsEncrypted,
    nonSystemSchemas: schemas.rows.map((row) => row.schema_name),
    nonSystemRelations: relations.rows,
    nonSystemRoutines: routines.rows,
    nonSystemTypes: types.rows,
    eventTriggers: eventTriggers.rows,
    publicCompaniesAndLedger: ledger.rows[0],
    preflightPassed: safeState,
  }, null, 2));
  if (!safeState) throw new Error('Refusing: live target or empty-schema checks failed.');
} finally {
  await closePool();
}
'@ | node --input-type=module -
if ($LASTEXITCODE -ne 0) { throw 'Read-only target preflight failed.' }
```

The printed target identity is intentionally sanitized; the connection URL and credentials must never be printed or pasted into logs. If the output does not show the expected host/database/role, public schema, and zero relations with no ledger, stop.

After explicit owner approval and recovery-option review, the migration command was executed:

```powershell
npm run db:migrate -- --force-production
```

It ran from `D:\BizFlow\server` using the existing native-`pg` runner. The in-run target guard passed, then each migration committed successfully.

## Migration order and expected objects

The runner sorts migration filenames lexically and commits each successful migration separately. `schema_migrations` is created before the migration transactions.

| Step | Expected result after that migration commits |
| --- | --- |
| Runner bootstrap | `public.schema_migrations` with `id` identity PK, unique `filename`, `checksum`, nonnegative `execution_ms`, and `applied_at`; initially no migration rows. |
| 001 | All 21 initial tables and 280 columns, 20 identity sequences, `set_updated_at()` and 14 update triggers, 45 foreign keys, and 62 explicitly declared indexes. |
| 002 | `purchase_receipt_events` (9 columns, identity sequence), its 3 FKs, named key/hash/company-key constraints, and `idx_purchase_receipt_events_company_purchase`. |
| 003 | `expenses.uq_expenses_id_company`; `purchase_payment_events` (11 columns, identity sequence), its 5 FKs, named key/hash/company-key constraints, and `idx_purchase_payment_events_company_purchase`. |
| 004 | `income.uq_income_id_company`; 004's duplicate/orphan preflight succeeds; two unique partial indexes on income/expenses; 6 composite source FKs; `financial_write_events` (13 columns, identity sequence), 6 FKs, check/unique constraints, and `idx_financial_write_events_company_created`. |

Expected final state: 24 domain tables (21 + 3 event tables), 25 total tables including the ledger, 313 domain columns plus 5 ledger columns, 23 domain identity sequences plus the ledger identity sequence, 65 foreign keys, 67 explicitly declared indexes plus constraint-backed indexes, 14 triggers, and the `set_updated_at()` function. Each of the four ledger rows must match the on-disk SHA-256 checksum.

## Transaction and rollback behavior

- The runner takes advisory lock `84920173`, bootstraps the ledger, and handles each pending migration in its own transaction. Migration DDL, that migration's ledger insert, and table-presence validation commit together.
- PostgreSQL supports transactional DDL for the statements used here. No migration uses `CREATE INDEX CONCURRENTLY` or explicit transaction control.
- On a migration error, the runner attempts `ROLLBACK`. The failed migration's DDL and ledger row should not persist; earlier successfully committed migrations remain applied. The bootstrap ledger itself is outside those transactions and may remain empty.
- Do not drop tables, truncate data, insert ledger rows manually, change migration checksums/files, or retry after an unexplained error. Stop and inspect target identity, ledger, and catalogs read-only first.
- A failure in 004's data preflight or unique indexes should roll back all 004 changes. If 001 reports `companies` already exists, stop: that contradicts the required empty-target preflight or indicates target drift. Never work around it with `IF NOT EXISTS`.

## Post-migration verification

First run the runner's status and offline validation:

```powershell
npm run db:migrate:status
npm run db:migrate:validate
```

Status must show all four migrations `APPLIED` with no checksum drift. Then, in a read-only SQL session confirmed to be on the same Neon production branch/database, run:

```sql
WITH expected(table_name) AS (
  VALUES
    ('companies'), ('roles'), ('permissions'), ('role_permissions'), ('users'),
    ('company_memberships'), ('categories'), ('products'), ('customers'), ('suppliers'),
    ('departments'), ('employees'), ('sales'), ('sale_items'), ('purchases'),
    ('purchase_items'), ('inventory_transactions'), ('payments'), ('expenses'), ('income'),
    ('activity_logs'), ('purchase_receipt_events'), ('purchase_payment_events'),
    ('financial_write_events')
)
SELECT e.table_name
FROM expected e
LEFT JOIN information_schema.tables t
  ON t.table_schema = 'public'
 AND t.table_type = 'BASE TABLE'
 AND t.table_name = e.table_name
WHERE t.table_name IS NULL
ORDER BY e.table_name;
```

Expected result: zero rows. Check total tables, FKs, sequences, triggers, and function:

```sql
SELECT
  (SELECT count(*) FROM information_schema.tables
   WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS public_base_tables, -- 25
  (SELECT count(*) FROM pg_catalog.pg_constraint c
   JOIN pg_catalog.pg_namespace n ON n.oid = c.connamespace
   WHERE n.nspname = 'public' AND c.contype = 'f') AS foreign_keys, -- 65
  (SELECT count(*) FROM pg_catalog.pg_class c
   JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'S') AS identity_sequences, -- 24
  (SELECT count(*) FROM pg_catalog.pg_trigger t
   JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
   JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND NOT t.tgisinternal) AS user_triggers, -- 14
  to_regprocedure('public.set_updated_at()') IS NOT NULL AS has_set_updated_at;
```

Also verify all 67 explicit index names listed in `NEON_DATABASE_DIAGNOSIS.md` are present in `pg_indexes` for `public`; inspect columns, named constraints, trigger bindings, identity ownership, and each ledger checksum against the files. The migration runner's 21-table check alone is insufficient.

Finally verify Render:

```powershell
Invoke-RestMethod -Method Get -Uri 'https://bizflow-1-1zxn.onrender.com/api/health'
```

Expected JSON reports `service = bizflow-server`, `status = ok`, and `database.connected = true`. This health request is read-only.

### Recorded execution results

- `001_initial_schema.sql`: applied (919 ms).
- `002_purchase_receipt_events.sql`: applied (563 ms).
- `003_purchase_payment_events.sql`: applied (562 ms).
- `004_financial_write_events.sql`: applied (574 ms).
- Migration status: all four `APPLIED`; all four ledger checksums match the files.
- Catalog verification: 24 domain tables + ledger (25 public base tables), 318 columns, 65 FKs, 67 explicit indexes, 24 identity sequences/columns, 14 triggers, and `set_updated_at()`.
- Migration validation passed. Render health returned `bizflow-server`, `ok`, and database connected.
- `npm test` stopped at the existing guard because `TEST_DATABASE_URL` is not configured; no integration tests ran. The focused migration-safety tests passed 7/7 when run directly.

## Failure response and recovery

1. Capture the sanitized error code/message and stop further migration attempts.
2. Re-run only the read-only target preflight, `npm run db:migrate:status`, and catalog queries. Do not print URLs or secrets.
3. If a migration failed, expect its transaction to have rolled back; confirm this from catalogs. Keep prior committed migrations intact.
4. If 001 failed with `42P07`, or any untracked/partial objects appear, stop and reconcile the actual target/schema. Do not drop, rename, baseline, or repair objects automatically.
5. If a later migration fails on data validation, preserve all data, identify the specific offending rows read-only, and prepare a forward-only correction for separate explicit approval. Do not manually record the migration as applied.
6. Use Neon Instant Restore only if recovery requires reverting the branch timeline and after confirming the exact pre-migration timestamp/LSN with read-only Time Travel. It overwrites the entire branch (all databases); Console creates a backup branch of the pre-restore state, but the restore itself still requires separate explicit approval. Prefer transaction rollback and forward repair over branch restore for a migration failure.

## Approval boundary

The runner guard was implemented and unit-tested before the approved run. No environment change, commit, or push was performed. The approved migration command has completed; do not rerun it unless a future migration is pending, its target/state preconditions are re-evaluated, and the owner explicitly approves:

```powershell
npm run db:migrate -- --force-production
```

The command above was executed under the recorded approval. It is not authorization for future migration runs.
