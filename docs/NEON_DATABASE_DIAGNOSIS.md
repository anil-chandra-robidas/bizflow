# Neon Production Database Diagnosis

**Investigation date:** 2026-12-31  
**Scope:** Read-only diagnosis and validation of the approved migration-runner safety guard, followed by the explicitly approved production migration on 2026-12-31.

## Summary

Before the approved migration, the configured Neon target was empty: it had no non-system relations, no `public.companies`, and no migration ledger. The earlier `relation "companies" already exists` error was not reproducible on that target. The approved migration later applied all four files successfully; post-migration checks now find all expected objects and four checksum-matching ledger entries.

The earlier error cannot be tied conclusively to a historical connection target because the failed process did not log its sanitized target identity. The current empty database plus missing ledger is consistent with the failed command having reached another target, or with objects having been removed after that attempt. It is not evidence that the current database has a partial schema.

## Pre-migration target identity and read-only evidence

The diagnostic immediately before migration used the native project `pg` pool configured by `server/src/config/env.js` and `server/src/config/db.js`. Before loading dotenv, no inherited `DATABASE_URL` was present; the effective target therefore came from `server/.env`. Only the host, database, and role are recorded here. The empty-state rows below are historical pre-migration observations; the successful migration results are recorded in the next section.

| Property | Observed value |
| --- | --- |
| Neon endpoint | `ep-damp-hall-botsg5py-pooler.c-11.us-east-2.aws.neon.tech` |
| Database / role | `neondb` / `neondb_owner` |
| `current_database()` / `current_user` | `neondb` / `neondb_owner` |
| Current schema / search path | `public` / `"$user", public` |
| Application name | `pgbouncer` |
| TLS | Encrypted client socket |
| PostgreSQL version | `18.7` |
| Non-system schemas | `public` only |
| Non-system catalog relations | 0 |
| Public base tables | 0 |
| `to_regclass('public.companies')` | `NULL` |
| `to_regclass('companies')` | `NULL` |
| Public `schema_migrations` | Absent |
| Ledger records | None |

Before execution, `npm run db:migrate:status` returned `PENDING` for all four migrations. Offline validation passed for all four files and confirmed the 21 initial table declarations.

No application tables existed before execution on this target. The four migration files create schema objects and the migration ledger; they do not seed business rows.

## Approved migration and post-migration verification

The approved command, run from `D:\BizFlow\server`, completed successfully:

```powershell
npm run db:migrate -- --force-production
```

The in-run guard passed on the migration runner's locked `PoolClient` before ledger creation. It confirmed the approved configured endpoint/database/role, live database and user, `public` schema, `"$user", public` search path, and TLS. The initial schema was empty and the ledger absent.

| Migration | Result | Runner-reported duration |
| --- | --- | ---: |
| `001_initial_schema.sql` | Applied; 21/21 initial tables verified | 919 ms |
| `002_purchase_receipt_events.sql` | Applied; initial table check passed | 563 ms |
| `003_purchase_payment_events.sql` | Applied; initial table check passed | 562 ms |
| `004_financial_write_events.sql` | Applied; initial table check passed | 574 ms |

Read-only catalog verification afterward confirmed:

- 24 domain tables plus `schema_migrations` (25 public base tables total), with no missing or unexpected tables.
- 318 columns across the public tables.
- Four ledger records, each matching the SHA-256 checksum of its migration file.
- 65 foreign keys, all 67 explicit migration indexes, 24 identity sequences, 24 identity columns, 14 user triggers, and `set_updated_at()`.
- Live identity remains `neondb` / `neondb_owner` in `public` over TLS.
- `npm run db:migrate:status` reports all four migrations `APPLIED`; `npm run db:migrate:validate` passes.
- Render `GET /api/health` reports `bizflow-server`, `ok`, and `database.connected: true`.
- `npm test` was attempted, but the project's safety guard stopped before running tests because `TEST_DATABASE_URL` is not configured. The focused migration-safety tests were run directly and passed (7/7).

## Migration runner findings

- `server/src/config/env.js` loads `server/.env` by an absolute path. It uses normal dotenv precedence: inherited process variables win unless explicitly overridden. The repeated pre-import check found no inherited `DATABASE_URL`, so `.env` was selected.
- The root npm scripts forward database commands to `server`; the migration and diagnostic code share the same config modules.
- `001_initial_schema.sql` declares `companies` once, with a plain `CREATE TABLE companies` (not `IF NOT EXISTS`).
- The runner takes a session advisory lock, creates `schema_migrations` **before** the individual migration transaction, then wraps each migration's SQL, ledger insert, and validation in `BEGIN`/`COMMIT`; on failure it attempts `ROLLBACK`.
- Consequently, a failed `001` on the same unchanged target would ordinarily leave the runner-created ledger table (but not the rolled-back `companies` table). The current target has neither. This strengthens, but does not prove, the historical-target/state-change explanation.
- Migration status checks the public ledger and checks file checksums; it does not compare all live columns, constraints, or indexes.
- The runner's initial-schema validation checks only the 21 required table names. The 002-004 validators check only that their added table exists, not its complete column/constraint/index definition.
- The runner calculates its final `totalPending` count from the initially loaded ledger map and does not update that map after each successful migration. On a fresh run it can therefore omit the final “Database is up to date” message even after successful commits. This does not change transaction outcomes; verify with a separate status run.
- Follow-up guard implementation: `server/src/db/migrationSafety.js` now treats non-local targets as protected, requires explicit production opt-in, and only accepts the approved production host/database/role tuple. Under the migration advisory lock, it verifies that same `PoolClient`'s live database, role, schema, search path, and TLS before ledger creation. If the public ledger is absent or empty, it also rejects pre-existing non-system relations, routines, types, or event triggers. This is an identity/empty-state guard, not a complete schema fingerprint; existing ledger rows still use the runner's checksum checks and its existing schema validators.
- The expected production tuple is intentionally fixed in code. A legitimate endpoint/database/role change must update the allowlist and tests before production migrations can run; other remote targets fail closed. `--force-production` does not skip these checks.

## Expected schema inventory

The source migration SQL is authoritative for exact types, nullability, defaults, check expressions, and index predicates. The complete column and object-name inventory below was extracted from all four files.

### Tables and columns

**001_initial_schema.sql — 21 tables, 280 columns**

| Table | Columns |
| --- | --- |
| `companies` | `id, name, slug, legal_name, tax_id, email, phone, address, logo_url, currency_code, default_tax_rate, timezone, fiscal_year_start_month, subscription_plan, subscription_status, notification_preferences, is_active, created_at, updated_at, deleted_at` |
| `roles` | `id, company_id, name, slug, description, is_system, created_at, updated_at` |
| `permissions` | `id, code, module, action, description, created_at` |
| `role_permissions` | `role_id, permission_id, created_at` |
| `users` | `id, full_name, email, password_hash, phone, avatar_url, status, two_factor_enabled, token_version, reset_token_hash, reset_token_expires_at, last_login_at, created_at, updated_at, deleted_at` |
| `company_memberships` | `id, user_id, company_id, role_id, status, created_at, updated_at` |
| `categories` | `id, company_id, name, code, description, status, created_at, updated_at, deleted_at` |
| `products` | `id, company_id, category_id, sku, name, description, unit, purchase_price, selling_price, stock_quantity, min_stock_level, image_url, status, created_at, updated_at, deleted_at` |
| `customers` | `id, company_id, name, contact_person, email, phone, billing_address, shipping_address, tax_number, payment_terms, credit_limit, status, notes, created_at, updated_at, deleted_at` |
| `suppliers` | `id, company_id, company_name, contact_person, email, phone, address, tax_number, payment_terms, status, notes, created_at, updated_at, deleted_at` |
| `departments` | `id, company_id, name, code, description, location, manager_employee_id, status, created_at, updated_at, deleted_at` |
| `employees` | `id, company_id, department_id, user_id, employee_code, full_name, email, phone, designation, employment_type, salary, hire_date, location, status, created_at, updated_at, deleted_at` |
| `sales` | `id, company_id, customer_id, created_by, invoice_number, sale_date, due_date, payment_terms, subtotal, discount_amount, tax_rate, tax_amount, grand_total, paid_amount, payment_status, order_status, notes, created_at, updated_at, deleted_at` |
| `sale_items` | `id, company_id, sale_id, product_id, product_name, sku, quantity, unit_price, discount_amount, line_total, created_at` |
| `purchases` | `id, company_id, supplier_id, created_by, po_number, order_date, expected_date, received_at, warehouse_location, subtotal, discount_amount, tax_amount, grand_total, paid_amount, payment_status, purchase_status, notes, created_at, updated_at, deleted_at` |
| `purchase_items` | `id, company_id, purchase_id, product_id, product_name, sku, quantity, received_quantity, unit_cost, line_total, created_at` |
| `inventory_transactions` | `id, company_id, product_id, created_by, transaction_type, quantity_change, quantity_before, quantity_after, reference_type, reference_id, reference_code, warehouse_location, notes, created_at` |
| `payments` | `id, company_id, payment_number, payment_type, sale_id, purchase_id, amount, payment_method, payment_date, reference_number, status, notes, recorded_by, created_at` |
| `expenses` | `id, company_id, expense_number, category, title, vendor_name, supplier_id, payment_id, amount, expense_date, payment_method, reference_number, status, notes, recorded_by, created_at, updated_at, deleted_at` |
| `income` | `id, company_id, income_number, category, title, source_name, sale_id, payment_id, amount, income_date, payment_method, reference_number, status, notes, recorded_by, created_at, updated_at, deleted_at` |
| `activity_logs` | `id, company_id, user_id, action, entity_type, entity_id, description, old_values, new_values, ip_address, user_agent, created_at` |

**002-004 add 3 tables and 33 columns**

| Migration | Table | Columns |
| --- | --- | --- |
| 002 | `purchase_receipt_events` | `id, company_id, purchase_id, created_by, idempotency_key, request_hash, response_status, response_body, created_at` |
| 003 | `purchase_payment_events` | `id, company_id, purchase_id, payment_id, expense_id, created_by, idempotency_key, request_hash, response_status, response_body, created_at` |
| 004 | `financial_write_events` | `id, company_id, actor_user_id, operation_type, idempotency_key, request_hash, response_status, response_body, sale_id, payment_id, income_id, expense_id, created_at` |

The runner separately creates `schema_migrations(id, filename, checksum, execution_ms, applied_at)`. Expected after all migrations: 24 domain tables plus this ledger, 318 total columns including the ledger.

### Constraints, foreign keys, and indexes

There are 65 foreign-key declarations in the migrations. They are listed as `source columns -> target columns (delete action)`; single-column inline constraints and composite constraints are both included.

- **001 (45):** `roles.company_id -> companies.id (RESTRICT)`; `role_permissions.role_id -> roles.id (CASCADE)`; `role_permissions.permission_id -> permissions.id (CASCADE)`; `company_memberships.user_id -> users.id (RESTRICT)`; `company_memberships.company_id -> companies.id (RESTRICT)`; `company_memberships.role_id,company_id -> roles.id,company_id (RESTRICT)`; `categories.company_id -> companies.id (RESTRICT)`; `products.company_id -> companies.id (RESTRICT)`; `products.category_id -> categories.id (RESTRICT)`; `customers.company_id -> companies.id (RESTRICT)`; `suppliers.company_id -> companies.id (RESTRICT)`; `departments.company_id -> companies.id (RESTRICT)`; `employees.company_id -> companies.id (RESTRICT)`; `employees.department_id -> departments.id (SET NULL)`; `employees.user_id -> users.id (SET NULL)`; `departments.manager_employee_id -> employees.id (SET NULL)`; `sales.company_id -> companies.id (RESTRICT)`; `sales.customer_id,company_id -> customers.id,company_id (RESTRICT)`; `sales.created_by,company_id -> company_memberships.user_id,company_id (RESTRICT)`; `sale_items.company_id -> companies.id (RESTRICT)`; `sale_items.sale_id,company_id -> sales.id,company_id (CASCADE)`; `sale_items.product_id,company_id -> products.id,company_id (RESTRICT)`; `purchases.company_id -> companies.id (RESTRICT)`; `purchases.supplier_id,company_id -> suppliers.id,company_id (RESTRICT)`; `purchases.created_by,company_id -> company_memberships.user_id,company_id (RESTRICT)`; `purchase_items.company_id -> companies.id (RESTRICT)`; `purchase_items.purchase_id,company_id -> purchases.id,company_id (CASCADE)`; `purchase_items.product_id,company_id -> products.id,company_id (RESTRICT)`; `inventory_transactions.company_id -> companies.id (RESTRICT)`; `inventory_transactions.product_id,company_id -> products.id,company_id (RESTRICT)`; `inventory_transactions.created_by,company_id -> company_memberships.user_id,company_id (RESTRICT)`; `payments.company_id -> companies.id (RESTRICT)`; `payments.sale_id -> sales.id (RESTRICT)`; `payments.purchase_id -> purchases.id (RESTRICT)`; `payments.recorded_by,company_id -> company_memberships.user_id,company_id (RESTRICT)`; `expenses.company_id -> companies.id (RESTRICT)`; `expenses.supplier_id -> suppliers.id (SET NULL)`; `expenses.payment_id -> payments.id (SET NULL)`; `expenses.recorded_by,company_id -> company_memberships.user_id,company_id (RESTRICT)`; `income.company_id -> companies.id (RESTRICT)`; `income.sale_id -> sales.id (SET NULL)`; `income.payment_id -> payments.id (SET NULL)`; `income.recorded_by,company_id -> company_memberships.user_id,company_id (RESTRICT)`; `activity_logs.company_id -> companies.id (RESTRICT)`; `activity_logs.user_id -> users.id (SET NULL)`.
- **002 (3):** `purchase_receipt_events.company_id -> companies.id (RESTRICT)`; `purchase_receipt_events.purchase_id,company_id -> purchases.id,company_id (RESTRICT)`; `purchase_receipt_events.created_by,company_id -> company_memberships.user_id,company_id (RESTRICT)`.
- **003 (5):** `purchase_payment_events.company_id -> companies.id (RESTRICT)`; `purchase_payment_events.purchase_id,company_id -> purchases.id,company_id (RESTRICT)`; `purchase_payment_events.payment_id,company_id -> payments.id,company_id (RESTRICT)`; `purchase_payment_events.expense_id,company_id -> expenses.id,company_id (RESTRICT)`; `purchase_payment_events.created_by,company_id -> company_memberships.user_id,company_id (RESTRICT)`.
- **004 (12):** `payments.sale_id,company_id -> sales.id,company_id (RESTRICT)`; `payments.purchase_id,company_id -> purchases.id,company_id (RESTRICT)`; `income.sale_id,company_id -> sales.id,company_id (RESTRICT)`; `income.payment_id,company_id -> payments.id,company_id (RESTRICT)`; `expenses.supplier_id,company_id -> suppliers.id,company_id (RESTRICT)`; `expenses.payment_id,company_id -> payments.id,company_id (RESTRICT)`; and the six `financial_write_events` references to `companies(id)`, `company_memberships(user_id,company_id)`, `sales(id,company_id)`, `payments(id,company_id)`, `income(id,company_id)`, and `expenses(id,company_id)`, all `RESTRICT`.

Named non-FK constraints:

- **001:** `uq_roles_id_company`, `uq_roles_company_slug`, `uq_roles_company_name`, `uq_permissions_module_action`, `uq_company_memberships_user_company`, `uq_categories_id_company`, `uq_products_id_company`, `uq_customers_id_company`, `uq_suppliers_id_company`, `uq_departments_id_company`, `uq_employees_id_company`, `uq_sales_id_company`, `chk_sales_due_date`, `uq_purchases_id_company`, `chk_purchases_expected_date`, `chk_inv_txn_sign`, `chk_inv_txn_math`, `uq_payments_id_company`, `uq_payments_company_number`, `chk_payments_target_xor`.
- **002:** `uq_purchase_receipt_events_id_company`, `chk_purchase_receipt_events_key`, `chk_purchase_receipt_events_request_hash`, `uq_purchase_receipt_events_company_key`.
- **003:** `uq_expenses_id_company`, `uq_purchase_payment_events_id_company`, `chk_purchase_payment_events_key`, `chk_purchase_payment_events_request_hash`, `uq_purchase_payment_events_company_key`.
- **004:** `uq_income_id_company`, `uq_financial_write_events_id_company`, `uq_financial_write_events_company_actor_key`, `chk_financial_write_events_operation`, `chk_financial_write_events_key`, `chk_financial_write_events_hash`, `chk_financial_write_events_status`, `chk_financial_write_events_reference_shape`.

Primary keys are declared on every table except `role_permissions`, whose primary key is `(role_id, permission_id)`; all other domain tables use the `id` primary key. `permissions.code` is also unique. Column-level CHECK/UNIQUE/REFERENCES clauses and the complete expressions for all named checks are retained verbatim in the four migration files; this avoids duplicating SQL expressions that could drift from the migration source.

The unnamed inline CHECK constraints are on these columns (the exact predicates and allowed values are in the indicated migration SQL): **001** `companies.default_tax_rate`, `companies.fiscal_year_start_month`, `companies.subscription_plan`, `companies.subscription_status`; `users.status`, `users.token_version`; `company_memberships.status`; `categories.status`; `products.purchase_price`, `products.selling_price`, `products.stock_quantity`, `products.min_stock_level`, `products.status`; `customers.credit_limit`, `customers.status`; `suppliers.status`; `departments.status`; `employees.employment_type`, `employees.salary`, `employees.status`; `sales.subtotal`, `sales.discount_amount`, `sales.tax_rate`, `sales.tax_amount`, `sales.grand_total`, `sales.paid_amount`, `sales.payment_status`, `sales.order_status`; `sale_items.quantity`, `sale_items.unit_price`, `sale_items.discount_amount`, `sale_items.line_total`; `purchases.subtotal`, `purchases.discount_amount`, `purchases.tax_amount`, `purchases.grand_total`, `purchases.paid_amount`, `purchases.payment_status`, `purchases.purchase_status`; `purchase_items.quantity`, `purchase_items.received_quantity`, `purchase_items.unit_cost`, `purchase_items.line_total`; `inventory_transactions.transaction_type`, `inventory_transactions.quantity_change`, `inventory_transactions.quantity_before`, `inventory_transactions.quantity_after`, `inventory_transactions.reference_type`; `payments.payment_type`, `payments.amount`, `payments.payment_method`, `payments.status`; `expenses.amount`, `expenses.payment_method`, `expenses.status`; and `income.amount`, `income.payment_method`, `income.status`. **002** and **003** each add an inline CHECK on `response_status`; 004's checks are all named in the list above. The only inline UNIQUE is `permissions.code`. All `NOT NULL`, defaults, types, and exact constraint expressions remain defined by the migration files, which are the source of truth.

The migrations declare **67 explicit indexes** (including partial and expression indexes):

- **001 (62):** `uq_companies_slug_active`, `idx_roles_company_id`, `idx_permissions_module`, `idx_role_permissions_permission_id`, `uq_users_email_active`, `idx_users_status`, `idx_users_reset_token_hash`, `idx_company_memberships_user_status`, `idx_company_memberships_company_status`, `idx_company_memberships_role_id`, `uq_categories_company_name_active`, `uq_categories_company_code_active`, `idx_categories_company_status`, `uq_products_company_sku_active`, `idx_products_company_category`, `idx_products_company_status`, `idx_products_company_name`, `idx_products_low_stock`, `uq_customers_company_email_active`, `idx_customers_company_name`, `idx_customers_company_status`, `uq_suppliers_company_email_active`, `idx_suppliers_company_name`, `idx_suppliers_company_status`, `uq_departments_company_name_active`, `uq_departments_company_code_active`, `idx_departments_company_status`, `uq_employees_company_code_active`, `uq_employees_company_email_active`, `uq_employees_company_user_active`, `idx_employees_company_department`, `idx_employees_company_status`, `uq_sales_company_invoice_active`, `idx_sales_company_sale_date`, `idx_sales_company_customer`, `idx_sales_company_statuses`, `idx_sale_items_sale_id`, `idx_sale_items_company_product`, `uq_purchases_company_po_active`, `idx_purchases_company_order_date`, `idx_purchases_company_supplier`, `idx_purchases_company_statuses`, `idx_purchase_items_purchase_id`, `idx_purchase_items_company_product`, `idx_inv_txn_company_created`, `idx_inv_txn_company_product`, `idx_inv_txn_reference`, `idx_payments_company_date`, `idx_payments_sale_id`, `idx_payments_purchase_id`, `idx_payments_company_type_status`, `uq_expenses_company_number_active`, `idx_expenses_company_date`, `idx_expenses_company_category`, `idx_expenses_company_status`, `uq_income_company_number_active`, `idx_income_company_date`, `idx_income_company_category`, `idx_income_company_status`, `idx_activity_logs_company_created`, `idx_activity_logs_company_entity`, `idx_activity_logs_company_user`.
- **002:** `idx_purchase_receipt_events_company_purchase`.
- **003:** `idx_purchase_payment_events_company_purchase`.
- **004:** `uq_income_company_payment_all`, `uq_expenses_company_payment_all`, `idx_financial_write_events_company_created`.

The explicit index inventory is additional to indexes PostgreSQL creates for primary-key and UNIQUE constraints.

### Sequences and other database objects

There are **23 identity columns/sequences**: `id` on `companies`, `roles`, `permissions`, `users`, `company_memberships`, `categories`, `products`, `customers`, `suppliers`, `departments`, `employees`, `sales`, `sale_items`, `purchases`, `purchase_items`, `inventory_transactions`, `payments`, `expenses`, `income`, `activity_logs`, `purchase_receipt_events`, `purchase_payment_events`, and `financial_write_events`. PostgreSQL owns these identity sequences; verify their actual catalog names with `pg_get_serial_sequence` rather than assuming names.

Migration 001 also creates `set_updated_at()` and 14 `BEFORE UPDATE` triggers: `trg_companies_updated_at`, `trg_roles_updated_at`, `trg_users_updated_at`, `trg_company_memberships_updated_at`, `trg_categories_updated_at`, `trg_products_updated_at`, `trg_customers_updated_at`, `trg_suppliers_updated_at`, `trg_departments_updated_at`, `trg_employees_updated_at`, `trg_sales_updated_at`, `trg_purchases_updated_at`, `trg_expenses_updated_at`, and `trg_income_updated_at`. Migration 004 contains one PL/pgSQL `DO` preflight block. No extension or custom type is required by these migrations.

The runner creates the separate `schema_migrations` table with an identity primary key, unique `filename`, `checksum`, nonnegative `execution_ms`, and `applied_at`; each successful migration must have one checksum-matching ledger record.

## Order, dependencies, and compatibility

The runner sorts filenames lexically, giving this required sequence:

1. **001** creates the base schema, including company, membership, composite unique keys, and `set_updated_at`; the department manager FK is added after `employees` to resolve the circular reference.
2. **002** depends on `companies`, `purchases(id, company_id)`, and `company_memberships(user_id, company_id)`.
3. **003** depends on 001 and adds `expenses(id, company_id)` before the purchase-payment event FKs use it. It also creates `purchase_payment_events`.
4. **004** adds `income(id, company_id)`, validates historical payment/source consistency, creates two unique partial indexes, adds composite source FKs, then creates `financial_write_events`.

Each SQL migration is transaction-compatible: there is no explicit `BEGIN`, `COMMIT`, `ROLLBACK`, or `CREATE INDEX CONCURRENTLY`. PostgreSQL transactional DDL covers its tables, indexes, constraints, function, triggers, and the 004 `DO` block. The code uses PostgreSQL identity columns, JSONB, PL/pgSQL, expression/partial indexes, composite foreign keys, and `information_schema`; these are supported by the observed PostgreSQL 18.7 server and the migration's stated PostgreSQL 14+ baseline.

Compatibility and behavioral notes:

- 001 is deliberately not rerunnable: it uses plain `CREATE TABLE`, so any pre-existing relation named `companies` in the effective search path raises `42P07`. Do not “fix” this with `IF NOT EXISTS`.
- 004 deliberately aborts if duplicate company/payment links or cross-company/missing source references are found. Those errors roll back the entire 004 transaction. An empty schema passes these data checks.
- 004 adds composite `ON DELETE RESTRICT` FKs where some earlier single-column FKs use `ON DELETE SET NULL` (`expenses.supplier_id`, `expenses.payment_id`, `income.sale_id`, and `income.payment_id`). The combined constraints can make deletion restrictive rather than nulling those references; this is a behavior to preserve/consider, not a PostgreSQL syntax incompatibility.
- The runner validates only table presence for the event migrations, and the 21-table check does not prove columns, constraints, indexes, sequences, or trigger definitions. Post-migration catalog verification is required.
- The local `NODE_ENV` is `development`, and local `CLIENT_URL` is not HTTPS. Switching it to `production` would fail `env.js` production validation until `CLIENT_URL` is HTTPS. No environment change is proposed here. The new guard protects remote targets regardless of `NODE_ENV`, so the previous development-mode bypass is closed for this runner.
- The pg connection emitted a driver warning about future `sslmode=require` semantics. The tested current connection is encrypted and `server/src/config/db.js` supplies certificate validation; do not alter SSL settings as part of this migration.

## Safety conclusion

Before execution, no baseline was appropriate because the inspected target was empty, not a complete untracked schema. The owner subsequently approved and the four migrations were applied in order using the existing transactional runner. The resulting ledger and schema were verified without manually inserting records or resetting/dropping anything.
