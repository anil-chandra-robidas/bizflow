# BizFlow ERP - Phase 10 Foreign-Key Delete Policy Validation

**Review date:** 2026-12-15
**Validation type:** Static schema/migration review and prior read-only evidence review
**Database writes:** None
**Application source changes:** None
**Migration 004:** Not created
**Final result:** NO-GO

> **2026-12-16 superseding status clarification:** The report's later evidence section records the isolated PostgreSQL 19 synthetic checks that were performed after earlier environment sections were written. Synthetic checks do not equal execution of Migration 004 DDL or migration-runner validation. Text that describes "no isolated validation" is historical to the corresponding section and must not be read as the current status. Migration 004 remains uncreated, DDL and runner validation remain **NOT RUN**, and GO remains blocked.

**Isolated PostgreSQL result:** AVAILABLE AND EXECUTED. PostgreSQL 19.0 server binaries and `psql` are installed locally. A private disposable cluster was initialized under the session directory on loopback port 55432 with trust authentication. Database `bizflow_phase10_test` was created; Migrations 001–003 were applied unchanged. No live or Docker database was used.

## 1. Validation Scope

This review used the four Phase 10 design documents and the actual Migration 001-003 DDL. It inspected:

- every existing FK involving income, expenses, payments, sales, purchases, and suppliers;
- all current `ON DELETE` and `ON UPDATE` actions visible in Migration 001;
- composite identity keys and event references in Migrations 002/003;
- the proposed 004 source, triple-key, event, uniqueness, and replay constraints;
- the owner decision state and remaining validation gates.

No live database connection was opened for this task. No migration, dependency, deployment, or database write was performed. No isolated PostgreSQL validation is claimed.

## 2. Static Findings

| Check | Result | Confidence |
|---|---|---|
| Supplier `(id, company_id)` identity | Exists as `uq_suppliers_id_company` | Static DDL confirmed |
| Sales `(id, company_id)` identity | Exists | Static DDL confirmed |
| Purchases `(id, company_id)` identity | Exists | Static DDL confirmed |
| Payments `(id, company_id)` identity | Exists | Static DDL confirmed |
| Expenses `(id, company_id)` identity | Exists from Migration 003 | Static DDL confirmed |
| Income `(id, company_id)` identity | Absent | Static DDL confirmed |
| Payment/sale/purchase delete actions | `RESTRICT` | Static DDL confirmed |
| Income/supplier/expense nullable source delete actions | `SET NULL` | Static DDL confirmed |
| Event actor and purchase references | Existing composite `RESTRICT` FKs | Static DDL confirmed |
| Proposed source composite action compatibility | `RESTRICT` conflicts with nullable simple `SET NULL` FKs | Technically established |
| Composite `SET NULL` on required tenant column | Not valid for preserving tenant isolation | Technically established |
| Historical replay table preservation | 002/003 must remain unchanged | Static DDL and design confirmed |

## 2.1 Actual Environment Evidence

The environment probe returned:

- `psql`: unavailable
- `postgres`: unavailable
- `pg_ctl`: unavailable
- Docker: installed
- Docker daemon: unavailable; Docker reported that `/pipe/dockerDesktopLinuxEngine` could not be found
- Podman: unavailable
- `TEST_DATABASE_URL`: unset

Updated environment evidence:

- PostgreSQL 19.0 `psql`, `postgres`, and `pg_ctl` binaries are available under `C:\Program Files\PostgreSQL\19\bin`.
- PostgreSQL service `postgresql-x64-19` is installed and listening on the system port 5432.
- Docker Desktop and Docker daemon are unavailable at the checked paths.
- A private PostgreSQL 19 cluster was initialized for testing on loopback port 55432.
- `TEST_DATABASE_URL` is not configured, but the private named `_test` database provides an isolated alternative.

The live `bizflow_erp` database was not connected to or modified.

## 3. Delete-Action Validation

The following relationship is confirmed:

| Existing FK | ON DELETE | ON UPDATE | Proposed 004 action | Result |
|---|---|---:|---:|---|
| `payments.sale_id -> sales.id` | `RESTRICT` | `NO ACTION` | Composite `RESTRICT` | Compatible action, broad tenant scope |
| `payments.purchase_id -> purchases.id` | `RESTRICT` | `NO ACTION` | Composite `RESTRICT` | Compatible action, broad tenant scope |
| `income.sale_id -> sales.id` | `SET NULL` | `NO ACTION` | Composite `RESTRICT` | Conflicting behavior |
| `income.payment_id -> payments.id` | `SET NULL` | `NO ACTION` | Composite `RESTRICT` | Conflicting behavior |
| `expenses.supplier_id -> suppliers.id` | `SET NULL` | `NO ACTION` | Composite `RESTRICT` | Conflicting behavior |
| `expenses.payment_id -> payments.id` | `SET NULL` | `NO ACTION` | Composite `RESTRICT` | Conflicting behavior |
| Event actor/referenced resources | `RESTRICT` | `NO ACTION` | Composite `RESTRICT` | Compatible replay policy |

No existing FK inspected in these DDL files uses `ON UPDATE` other than `NO ACTION`.

## 4. Prior Live Evidence Reviewed

The prior Phase 10 technical validation reported:

- no duplicate non-null payment groups in the inspected live snapshot:
  - income: zero duplicate `(company_id, payment_id)` groups;
  - expenses: zero duplicate `(company_id, payment_id)` groups;
- no archived linked income/expense rows in the inspected snapshot;
- zero mismatches across the inspected payment/sale/purchase, income/sale/payment, and expense/supplier/payment pairs;
- supplier `(id, company_id)` unique key present;
- source FK actions as listed above.

These results are snapshot evidence only. They do not validate the Migration 004 DDL or authorize schema changes, and they do not prove every historical semantic invariant.

## 5. Composite-FK Validation

The proposed triple keys are structurally possible, but only after adding:

- `UNIQUE (id, company_id, sale_id)` on `payments`;
- `UNIQUE (id, company_id, sale_id, payment_id)` on `income`;
- `UNIQUE (id, company_id)` on `income`.

Their event FKs should use `ON DELETE RESTRICT` to preserve replay integrity.

The source-pair `income.payment_id -> payments(id, company_id, sale_id)` FK is safe as event precision, but adding it as an income source-link action may interact with the existing simple `income.payment_id SET NULL` FK and must not be bundled with a delete-policy change.

## 6. Required Future Validation

No isolated PostgreSQL validation was performed. Before Migration 004 can be created, execute this validation in a disposable database ending `_test`:

1. Apply Migrations 001-003 through the existing runner.
2. Re-inspect catalog metadata for exact constraints, indexes, and delete/update actions.
3. Test all-row income/expense duplicate payment links, including archived rows.
4. Test cross-company source and event references.
5. Add the approved 004 SQL only after the data preflight passes.
6. Test same-company inserts, cross-company rejection, archived and active payment-link uniqueness, null links, and operation reference shapes.
7. Test sale-create, sale-payment, manual-income, and manual-expense replay, payload mismatch, concurrency, and transaction rollback.
8. Test Purchase 002/003 replay regressions without changing those migrations.
9. Induce controlled DDL failure and verify full rollback and unchanged migration checksum/status.
10. Measure lock impact against representative test data.

## 6.1 Isolated Test Evidence

The following isolated tests were executed in PostgreSQL 19.0 on `bizflow_phase10_test`:

| Test | Required evidence | Actual result |
|---|---|---|
| Composite `SET NULL` with `NOT NULL company_id` | Delete parent and observe only nullable source ID behavior | **PASS (policy rejected):** deleting the parent raised `23502 NOT NULL VIOLATION` while the action attempted to affect `company_id` |
| Composite `RESTRICT` source/delete behavior | Delete parent and confirm the delete is blocked | **PASS:** deleting the parent raised a foreign-key `RESTRICT` violation |
| Composite `NO ACTION` source/delete behavior | Confirm immediate or deferred blocking behavior | **PASS:** deleting the parent raised a foreign-key `NO ACTION` violation |
| Cross-company composite insert | Reject `(id, company_id)` mismatch | **PASS:** insert failed because `(payment_id, company_id)` was absent from the composite parent key |
| Simple payment FK `SET NULL` | Confirm only `payment_id` is nulled and tenant column remains | **PASS:** deleting the parent nulled `payment_id` and left `company_id=1` |
| Archived linked rows | Confirm an all-row partial unique index rejects a second active/archived link | **PASS (synthetic):** duplicate active/archived insert raised a unique-constraint violation |
| Replay event delete | Confirm referenced source deletion is blocked under `RESTRICT` | **PASS (synthetic):** replay-style composite `RESTRICT` blocked parent deletion |
| DDL rollback | Inject failure and confirm no partial objects/checksum | **PASS (transaction shape):** duplicate DDL failed; `ROLLBACK` removed the first object; `to_regclass` returned NULL |

The all-row archived test used synthetic fixtures and a synthetic partial index, not the repository's existing `income` or `expenses` data. The disposable database had zero current linked income/expense rows.

No claim is made that PostgreSQL behavior was demonstrated against an instance. The static result is sufficient only for design rejection of composite `SET NULL`; it is not a substitute for isolated DDL validation.

## 7. Tenant-Isolation Gate

The design passes the tenant-isolation review only for event and replay references:

- event company FK;
- `(actor_user_id, company_id)` membership FK;
- `(sale_id, company_id)`, `(payment_id, company_id)`, `(income_id, company_id)`, and `(expense_id, company_id)` FKs;
- actor/event key scope.

Broad source-link tenant enforcement remains unresolved. It must not be weakened:

- do not replace existing `NOT NULL company_id` columns with nullable columns;
- do not add composite `SET NULL` source FKs;
- do not add composite `RESTRICT` source FKs that change established delete semantics;
- keep source-module same-sale/same-payout associations in guarded transactions until separately approved database constraints exist.

## 8. Replay and Historical-Record Gate

Replay integrity requires:

- event rows remain append-only;
- event source references use `RESTRICT`;
- payment-link uniqueness includes archived rows;
- no reconciliation or historical rewriting occurs inside 004;
- no event rows are dropped during application rollback;
- Purchase 002/003 replay contracts remain unchanged;
- exact replay is explicitly defined as successful status plus JSON value until API ownership approves byte-level replay.

## 9. Remaining Blockers

1. Owner approval is still pending for 004 scope and replay operations.
2. The latest policy removes broad source composite-FK hardening from 004: existing source FKs and delete actions must remain unchanged. This resolution is explicit and requires owner confirmation.
3. All-row archived/active duplicate preflight must be repeated on the real 001–003 target snapshot immediately before migration creation.
4. Migration 004 DDL and migration-runner validation are **NOT RUN** because creating Migration 004 is prohibited.
5. Replay integration, concurrency, mismatch, and transaction rollback tests are **NOT RUN** because application source and migration 004 do not exist and no migration is authorized.
6. Sales client rollout/cutoff and legacy missing-key behavior remain unresolved.
7. Lock-window, backup, deployment, forward-fix, and migration checksum validation remain unresolved.
8. `TEST_DATABASE_URL` remains unset; the private PostgreSQL cluster is an available alternative, but it is not configured as the application test environment.

## 9.1 Recommended FK Policy

Use the following policy:

1. Preserve existing simple income/expense/supplier/payment source FKs and their current `SET NULL` or `RESTRICT` delete actions.
2. Do not add composite source FKs to income or expenses in Migration 004 if that would change their delete behavior.
3. Use composite `RESTRICT` FKs only for replay-event references and other historical references that must survive while source rows exist.
4. Do not use composite `SET NULL` for source links: PostgreSQL applies the action to every FK column, including required `company_id`.
5. Use `NO ACTION` only as an intentionally separate blocking policy, not as a substitute for source `SET NULL`; it is not recommended for this migration.

## 10. Final Status

**NO-GO** for creating Migration 004.

The recommended technical resolution is an event-only 004: preserve existing source-FK delete actions, add composite tenant FKs only on event references, add the required income/triple identities and payment-link uniqueness, and defer broad source-link hardening to a separately approved migration. This is behavior-preserving and stronger for replay integrity, but owner approval and isolated PostgreSQL validation are still required.

**GO/NO-GO: NO-GO** for creating Migration 004.

Verified isolated PostgreSQL evidence resolves the composite-FK delete-policy question and proves that the latest policy is necessary: preserve existing source FKs and use `RESTRICT` for replay/event references. It does not provide isolated 004 DDL, replay application, migration checksum, or migration-runner evidence because Migration 004 must remain uncreated. No live database or existing migration was modified.
