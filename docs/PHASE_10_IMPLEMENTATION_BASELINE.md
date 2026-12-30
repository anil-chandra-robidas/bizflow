# BizFlow ERP - Phase 10 Implementation Baseline

**Status:** Step 1 architecture and scope verification; no implementation authorized by this baseline  
**Project:** `D:\BizFlow`  
**Inputs:** Phase 10 plan, decision/migration review, financial preflight, owner-decision matrix, final pre-implementation audit, readiness report, and existing source/schema evidence cited by those reviews  
**Safety:** No application source, migration, schema, database, seed, dependency, or deployment was changed. No database was connected to for this baseline.

## 1. Executive Finding

The proposed Finance feature fits the existing PostgreSQL/Express/React application, but the launch authorization and the approval records are inconsistent. The kickoff authorizes starting Phase 10; the owner-decision and final-audit documents still mark specific accounting, idempotency, compatibility, migration, and roadmap decisions as pending. This baseline records that mismatch without treating the kickoff as approval of each unresolved design choice.

Implementation remains gated on decisions that affect the relevant work. In particular, Migration 004 cannot be finalized until its source-link constraint scope and soft-delete uniqueness behavior are decided. The baseline does not resolve or override these pending decisions.

The prior preflight/audit reports state that migrations 001-003 are applied and that the tested duplicate-link and cross-company checks found no conflicts. Those are historical report results, not a fresh database check in this task; they do not prove semantic duplicate absence or authorize a migration.

## 2. Existing Architecture

- **Persistence:** PostgreSQL, native SQL through the existing `pg` connection/transaction architecture; no ORM/Prisma. The initial schema declares PostgreSQL 14+ and 21 initial tables. The migration runner is reported to use an advisory lock, checksums, and a transaction per migration, with status/production guards.
- **Backend:** Node.js and Express, organized as routes → controllers → services → repositories, with request validators and parameterized SQL. Existing route middleware provides authentication, active-membership/company context, client-company-override rejection, and permission checks.
- **Tenant/RBAC:** `company_memberships` binds a user to a company and role; permissions are resolved for the active membership. Finance permissions (`finance:read`, `finance:create`, `finance:update`, `finance:delete`) already exist in the seed/catalog; seed role examples are not runtime authorization guarantees.
- **Audit:** `activity_logs` is the established audit store. Existing write flows record audit activity in their transactions; Finance writes must do likewise so an audit failure rolls back the financial mutation.
- **Frontend:** React with Redux Toolkit, feature-oriented API/state/pages, protected routes, and shared UI components. `/finance/*` is currently a placeholder, not a Finance implementation.
- **Tests:** Backend integration tests are guarded by `NODE_ENV=test`, `TEST_DATABASE_URL`, and a database name ending `_test`; the guard refuses `bizflow_erp`. Use only the isolated test database for any later migration/test work.
- **Migration/test references found in the source audit:** `database/migrations/001_initial_schema.sql`, `002_purchase_receipt_events.sql`, `003_purchase_payment_events.sql`, `database/schema.sql`, `database/seeds/seed.sql`, `server/src/db/schemaConstants.js`, `server/src/db/migrate.js`, `server/src/config/db.js`, `server/src/config/env.js`, and `server/tests/auth.test.js`.

## 3. Existing Database Constraints

Verified against the schema/migration evidence and corroborated by the read-only planning reports:

| Area | Existing protection | Gap relevant to Phase 10 |
|---|---|---|
| Company-scoped records | Financial/source rows carry `company_id`; source and event tables expose composite identities in several places. | Not every source relationship enforces company identity in the database. |
| `payments` | Composite identity `(id, company_id)`, company-scoped unique payment number, sale-or-purchase target XOR check, and foreign keys to target rows. | The target foreign keys are not all composite tenant FKs. |
| `income` | Company-scoped active income-number uniqueness; optional sale/payment references. | No `(id, company_id)` unique key and no unique per-company payment link. Source references are not all composite tenant FKs. |
| `expenses` | Company-scoped active expense-number uniqueness; migration 003 adds `UNIQUE (id, company_id)`. | No unique per-company payment link; source references are not all composite tenant FKs. |
| Purchase replay | Migrations 002/003 create receipt/payment event tables with company-scoped key uniqueness, key/hash/status checks, and composite tenant references. Migration 003's purchase-payment event points to purchase, payment, expense, and membership. | Do not alter the established event tables or weaken their current replay contract. |
| Migration 004 | Absent. | No event table, 004-specific schema validation, or approved final constraint inventory exists. |

The preflight reports found no duplicate active `(company_id, payment_id)` income/expense links and no tested cross-company mismatches at the time of those reports. Direct SQL or future writers could still create mismatched source links under the existing non-composite FKs.

## 4. Sales and Purchase Replay Contracts

**Purchase (preserve migration 003 behavior):** Purchase receipt and supplier-payment writes require `Idempotency-Key` (1–128 characters using the established allowed-character pattern), compute a canonical request hash, and persist the response with the transactional business writes. An exact retry returns the saved HTTP status/body; reuse with a different payload conflicts. Purchase payment and its linked expense, purchase balance/status, audit row, and replay event are committed together. Purchase payment allocation locks the company row. Migration 003 and this API behavior are invariants, not redesign targets.

**Sales (current behavior, not a replay contract):** `POST /api/sales` and `POST /api/sales/:id/payments` do not require or persist an idempotency key and do not replay exact stored responses. Sale creation is transactional and locks the company row for invoice allocation; follow-up payment locks the sale row and uses unlocked `MAX + 1` payment/income allocation. A committed retry can therefore repeat a sale/payment effect. The proposed durable Sales replay behavior and missing-key transition are not active.

## 5. Finance Page and API Mapping

| Stitch reference / route | Proposed page | API mapping |
|---|---|---|
| `l1._bizflow_finance_overview` / `/finance` | Finance overview | `GET /api/finance/summary`, `GET /api/finance/transactions` |
| `l2._bizflow_expense_tracking` / `/finance/expenses` | Expense register | `GET/POST /api/finance/expenses`, `PUT/DELETE /api/finance/expenses/:id`, `GET /api/finance/categories?type=expense` |
| `l3._bizflow_general_ledger` / `/finance/ledger` | Single-entry operational transaction history, not a double-entry ledger | `GET /api/finance/transactions`, `GET/POST /api/finance/income`, `GET /api/finance/categories?type=income` |

The final implementation plan additionally proposes `GET /api/finance/income` and `PUT/DELETE /api/finance/income/:id`. The readiness report says the page map does not define income update/delete and they must not be added without separate approval. This API conflict remains unresolved. The Stitch CSV export is deferred to Reports in the final plan; older planning material leaves CSV ownership for decision.

All shown values must come from tenant-scoped existing records. Treat `income` and `expenses` as the register sources; do not count linked `payments` a second time. Replace mock cash balance/profit/account/journal claims with approved operational labels. Whether “recorded net movement” is shown remains pending.

## 6. Exact File Impact Inventory

The following paths are explicitly identified by the reviewed implementation/readiness plans. “Proposed” does not mean approved.

**New files proposed**

| Path | Purpose |
|---|---|
| `database/migrations/004_financial_write_events.sql` | Proposed additive replay-event and linked-payment constraints; absent today. |
| `server/src/routes/finance.routes.js` | Finance route definitions and existing auth/tenant/RBAC middleware. |
| `server/src/controllers/finance.controller.js` | Request/response handling. |
| `server/src/validators/finance.validator.js` | Query/body validation and normalization. |
| `server/src/services/finance.service.js` | Finance operations, source-row guards, transactions, audit and allocation. |
| `server/src/repositories/finance.repository.js` | Company-scoped SQL queries and explicit DTO data. |
| `server/tests/finance.test.js` | Guarded Finance integration coverage. |
| `client/src/features/finance/services/financeApi.js` | Finance API client. |
| `client/src/features/finance/store/financeSlice.js` | Finance Redux Toolkit state and tenant reset behavior. |
| `client/src/features/finance/pages/FinanceOverviewPage.jsx` | `/finance` page. |
| `client/src/features/finance/pages/ExpenseTrackingPage.jsx` | `/finance/expenses` page. |
| `client/src/features/finance/pages/GeneralLedgerPage.jsx` | `/finance/ledger` operational-history page. |

**Existing paths identified for modification or integration**

| Path | Expected change |
|---|---|
| `server/src/routes/index.js` | Register Finance routes. |
| `client/src/routes/AppRouter.jsx` | Replace Finance placeholder routes with the three Finance pages and existing protected-route conventions. |
| `server/src/routes/sale.routes.js` | Add Sales key handling only after the key/cutoff policy is approved. |
| `server/src/controllers/sale.controller.js` | Pass approved replay context through. |
| `server/src/validators/sale.validator.js` | Validate Sales replay header/contract if approved. |
| `server/src/services/sale.service.js` | Atomic replay and company-first financial-number allocation if approved. |
| `server/src/repositories/sale.repository.js` | Persist/read event and transaction rows if approved. |
| `server/src/db/migrate.js` | Extend migration validation only if its current validator requires explicit 004 object checks. |
| `database/schema.sql` | Verify whether the repository maintains a schema snapshot that must reflect 004; the reviewed plans do not settle this convention. |

Sales frontend API/UI/state paths for key generation and pending-payload retention were not named in the reviewed plans and must be identified before editing. The same applies to the exact paths of existing auth/RBAC/audit middleware and the existing Sales/Purchase integration-test files; use the established middleware and tests rather than introducing parallel infrastructure. Purchase service/repository code is not proposed for replay-contract changes; any shared allocator integration must retain the existing Purchase company lock and pass its replay regression tests.

## 7. Remaining Unresolved Decisions

The owner-decision matrix and final audit still mark these as pending:

1. Operational Finance versus double-entry/accounting scope; formal P&L, margin, balance-sheet, cash/bank, accrual, aging, and accounting classification deferrals.
2. Whether to display “recorded net movement.”
3. Source ownership and whether source-linked income/expense rows are immutable through Finance; operational-only `Inventory Purchase` treatment and reservation.
4. Mandatory idempotency for Sales create/payment and manual Finance income/expense; key scope, cross-operation reuse, canonicalization/default semantics, exact conflict behavior, and event retention.
5. Sales legacy-client compatibility policy, coordinated release date, cutoff, stale-client response, and telemetry/rollback handling. The proposed 30-day window has no start/cutoff date.
6. Migration 004 necessity/scope, one migration versus staging, all four operation domains, source-link composite-FK scope, event reference-shape checks, and the migration validator inventory.
7. Whether payment-link uniqueness includes soft-deleted rows or only active rows.
8. Whether income update/delete APIs are in scope; whether CSV belongs to Finance or Reports.
9. Financial numbering policy: UTC year, company-row lock, soft-deleted-row sequence reuse, and the cross-module lock order.
10. Roadmap reclassification: Finance → Reports → User Management/Roles → Settings versus older phase assignments.
11. Fresh target/test-database preflight, conflict reconciliation ownership, backup requirement, lock assessment, and forward-recovery policy.

## 8. Migration 004 - Proposed Constraint Inventory

This is the consolidated **candidate** from the planning documents, not approved SQL. No unresolved choice below is silently decided.

**Proposed objects/constraints**

- `income`: `UNIQUE (id, company_id)` for tenant-composite event references.
- `income`: unique `(company_id, payment_id)` for non-null source-payment links.
- `expenses`: unique `(company_id, payment_id)` for non-null source-payment links.
- New `financial_write_events` columns: identity `id`, `company_id`, `actor_user_id`, `operation_type`, `idempotency_key`, 64-character SHA-256 `request_hash`, `response_status`, `response_body JSONB`, nullable `sale_id`, `payment_id`, `income_id`, `expense_id`, and `created_at`.
- Event uniqueness: `UNIQUE (company_id, actor_user_id, idempotency_key)`.
- Event checks: supported operation names (`sale_create`, `sale_payment`, `manual_income_create`, `manual_expense_create`); established 1–128 character key syntax; lowercase 64-hex hash; successful stored response status; and operation-specific resource/reference shape.
- Event tenant references: company FK; `(actor_user_id, company_id)` membership FK; composite `(resource_id, company_id)` references to `sales`, `payments`, `income`, and `expenses` as applicable.
- Event lookup indexes sufficient for company-scoped key/resource queries.

**Unresolved before this inventory can be frozen**

- Whether the two payment-link indexes apply to active rows only (`deleted_at IS NULL`) or to all rows, including archived links.
- Whether 004 also hardens existing `payments → sales/purchases` and `income/expenses → source/payment` relationships with composite tenant FKs, or limits composite FKs to the new event table.
- The precise allowed nullable-reference shape for each operation (notably a sale create with no initial payment), and whether operation/resource identity needs database checks beyond the hash.
- Which indexes are required and whether all four operations must ship together.
- Whether actor-plus-key uniqueness applies to every new operation; Purchase remains independently scoped to `(company_id, idempotency_key)` and must not be changed.

The proposal adds no historical event backfill, category/accounting tables, or historical row rewrite/deduplication. Any preflight conflict blocks migration pending a separate reconciliation decision.

## 9. Implementation Dependency Graph

```text
Record/resolve owner decisions and freeze API/scope
                         |
          +--------------+------------------+
          |                                 |
Fresh read-only preflight          Sales client/key/cutoff contract
          |                                 |
Freeze 004 inventory -> isolated-test DB migration validation
          |                                 |
          +----------> Sales replay + shared company number locking
                                      |
Existing auth/company context/RBAC + transactional audit
                                      |
                    Finance backend APIs and source-row protections
                                      |
                     Finance API contracts and tenant reset behavior
                                      |
                  Stitch l1-l3 pages / responsive states
                                      |
       RBAC + tenant + audit + concurrency + security + regression QA
                                      |
                               Final QA report
```

Purchase replay behavior is a preserved dependency and regression gate throughout; it is not replaced by Finance. Authentication, active company membership, permission enforcement, SQL parameterization, and transactional audit behavior are foundational requirements for the Finance APIs, not a reason to duplicate those systems.

## 10. Test and Rollback Strategy

**Tests and migration validation**

- Keep all integration/migration tests on an isolated database selected by `TEST_DATABASE_URL`, with `NODE_ENV=test` and a database name ending `_test`. Never use the production database or production data for tests.
- Run migration offline/structural validation first; then apply and validate 004 only on the guarded isolated test database after its exact SQL is approved. Do not query or alter a database during this baseline task.
- Cover 004 constraints, rollback-on-migration-failure, duplicate/cross-company rejection, and migration status/checksum behavior.
- Cover Sales create/payment exact replay, same-key payload/operation/resource mismatch, concurrent retries, side-effect atomicity, missing-key compatibility states, and shared-number contention.
- Cover Purchase exact replay and mismatch behavior unchanged, including its response shape and side effects.
- Cover Finance RBAC by operation, auth/membership/company overrides, cross-company IDs, source-row immutability, category and status/date/amount validation, list/summary reconciliation, audit rollback, and tenant-specific frontend state clearing.
- Run responsive checks at 375px/768px/1440px, frontend production build, backend regression, and concurrency/security checks after implementation.

**Rollback**

- Migration execution is expected to use the existing per-migration transaction; a failed migration must leave 004 unapplied. Verify this behavior in the isolated database.
- Normal application rollback must not drop the replay event table, event rows, or uniqueness constraints: removing them reopens duplicate/replay risks. Withdraw guarantees only through an explicitly approved forward fix.
- Do not rewrite or clean existing financial records in the migration. If fresh preflight finds conflicts, stop and obtain an approved reconciliation plan.
- Any production migration/deployment remains prohibited by the kickoff rules. Backup, production lock window, and operational recovery approvals remain unresolved and out of scope here.

## 11. Step 1 Exit

Architecture and the candidate scope are documented. Step 1 does not authorize or begin Step 2. The specific approval contradictions and unresolved migration choices above must be reconciled before the affected design or implementation proceeds. No source code or database was changed or accessed for this baseline.
