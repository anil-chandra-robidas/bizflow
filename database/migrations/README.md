# BizFlow ERP — Database Migrations & Rollback Strategy

This directory stores versioned, forward-only native PostgreSQL SQL migrations executed by [migrate.js](file:///D:/BizFlow/server/src/db/migrate.js) via `node-postgres` (`pg`) — **no ORM migration tool is used**.

---

## 1. Directory Layout

```text
database/
├── schema.sql                  # Canonical 21-table reference DDL
├── migrations/
│   ├── README.md               # Migration workflow, tracking, and rollback guide
│   ├── 001_initial_schema.sql  # Initial 21-table ERP schema
│   └── 002_*.sql               # Future incremental schema changes
└── seeds/
    └── seed.sql                # Idempotent permissions, demo company, roles & sample data
```

### Naming Rules
- Prefix files with zero-padded 3-digit sequence numbers: `001_initial_schema.sql`, `002_<descriptive_name>.sql`.
- Use lowercase `snake_case`.
- Keep migration files pure SQL DDL without nested `BEGIN;` / `COMMIT;` statements; [migrate.js](file:///D:/BizFlow/server/src/db/migrate.js) wraps each migration inside its own explicit PostgreSQL transaction (`BEGIN` ... `COMMIT` / `ROLLBACK`).

---

## 2. Migration Tracking (`schema_migrations`)

Before applying any migration, [migrate.js](file:///D:/BizFlow/server/src/db/migrate.js) creates and queries operational tracking metadata in PostgreSQL:

```sql
CREATE TABLE IF NOT EXISTS schema_migrations (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    filename     VARCHAR(255) NOT NULL UNIQUE,
    checksum     VARCHAR(64) NOT NULL,
    execution_ms INTEGER NOT NULL CHECK (execution_ms >= 0),
    applied_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

*(Note: `schema_migrations` is internal migration-runner metadata, separate from the 21 business domain tables.)*

### Runner Safety Guarantees
1. **Advisory Locking:** Acquires `pg_advisory_lock(84920173)` for the duration of the run so concurrent deployments cannot race on migrations.
2. **Checksum Integrity:** Computes SHA-256 over every `.sql` file. If an already-applied migration was edited on disk, the runner aborts immediately instead of silently drifting.
3. **Production Guard:** Refuses to execute when `NODE_ENV=production` unless `--force-production` or `ALLOW_PRODUCTION_MIGRATION=true` is explicitly supplied.
4. **Transactional Atomicity:** Each pending migration + its `schema_migrations` insert run in one transaction (`BEGIN` -> DDL -> `INSERT INTO schema_migrations` -> schema validation -> `COMMIT`, or full `ROLLBACK` on error).
5. **Post-Migration Validation:** Verifies all 21 expected domain tables exist in `information_schema.tables` (`table_schema = 'public'`) before committing `001_initial_schema.sql`.

---

## 3. Commands

Run from `D:\BizFlow` (project root) or `D:\BizFlow\server`:

```bash
# Offline / pre-flight validation of migration files (safe, non-destructive)
npm run db:migrate:validate

# Check applied vs. pending migration status
npm run db:migrate:status

# Apply pending migrations
npm run db:migrate

# Run idempotent seed data
npm run db:seed
```

---

## 4. Documented Rollback Strategy

### 4.1 Production & Staging Policy (Forward-Fix First)
In production or shared staging environments with live business data:
1. **Never run destructive `DROP TABLE` scripts against live data.**
2. **Mandatory Pre-Migration Backup:** Take a logical snapshot before applying any new migration:
   ```bash
   pg_dump --format=custom --no-owner --file="bizflow_pre_migration_$(date +%Y%m%d_%H%M%S).dump" "$DATABASE_URL"
   ```
3. **Forward-Fix Migrations:** If a deployed migration (`002_*`, `003_*`) introduces an issue, prefer writing a compensating forward migration (`004_revert_*.sql`) rather than mutating history, or restore from the pre-migration `pg_dump` backup using `pg_restore --clean --if-exists`.

### 4.2 Clean Teardown / Rollback SQL for `001_initial_schema.sql` (Local Dev / Empty Reset Only)
If `001_initial_schema.sql` must be completely rolled back on a non-production/disposable database, execute the following reverse-dependency `DROP` sequence inside a transaction (breaks the `departments` ↔ `employees` circular FK first, then drops tables in child-to-parent order):

```sql
BEGIN;

ALTER TABLE IF EXISTS departments
    DROP CONSTRAINT IF EXISTS fk_departments_manager_employee;

DROP TABLE IF EXISTS activity_logs;
DROP TABLE IF EXISTS income;
DROP TABLE IF EXISTS expenses;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS inventory_transactions;
DROP TABLE IF EXISTS purchase_items;
DROP TABLE IF EXISTS purchases;
DROP TABLE IF EXISTS sale_items;
DROP TABLE IF EXISTS sales;
DROP TABLE IF EXISTS employees;
DROP TABLE IF EXISTS departments;
DROP TABLE IF EXISTS suppliers;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS company_memberships;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS role_permissions;
DROP TABLE IF EXISTS permissions;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS companies;

DROP FUNCTION IF EXISTS set_updated_at();

DELETE FROM schema_migrations WHERE filename = '001_initial_schema.sql';

COMMIT;
```
