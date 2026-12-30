# BizFlow ERP - Migration 004 Validation Report

**Review date:** 2026-12-14  
**Status:** Design validation complete; **NOT READY TO CREATE**  
**Scope:** Review of `PHASE_10_MIGRATION_004_FINAL_DESIGN.md` against the schema/migration facts recorded in the implementation baseline and the actual migration excerpts inspected in the Phase 10 source audit.  
**Safety:** No application source, migration, schema, database, seed, dependency, or configuration was changed. No database was accessed and no database-writing test was run.

## 1. Executive Result

The revised design is materially stronger than its first draft: it now defines all-row payment-link uniqueness, adds tenant-composite source FKs, and adds triple keys/FKs to bind Sales events to the same sale/payment/income pair. It also corrects the earlier claim that `NOT VALID` meaningfully shortens lock time when validation is performed inside the same migration transaction.

**Migration 004 is not ready to create.** The referenced `(id, company_id)` key for `suppliers` and existing FK delete actions have not been verified against exact migration 001 DDL. The historical preflight does not explicitly establish that every archived payment link was checked. The owner decision record still marks migration scope, broad source-FK hardening, all-row uniqueness, and idempotency behavior pending. The design file now records these findings and remains a proposal.

No SQL migration file was created or applied.

## 2. Schema and Migration Review

| Object / relationship | Existing evidence | Proposed design validation |
|---|---|---|
| `payments(id, company_id)` | Existing composite identity; migration 003 event references use this key. | Valid FK target for payment/company references. |
| `sales(id, company_id)` | Existing source composite identity used by the migration/event design evidence. | Valid target, subject to confirming the exact unique constraint in the source DDL before authoring. |
| `purchases(id, company_id)` | Migration 002/003 event references use company-composite purchase identity. | Valid target; Purchase links remain same-company. |
| `expenses(id, company_id)` | Migration 003 explicitly adds `UNIQUE (id, company_id)`. | Valid target for new event and composite payment references. |
| `income(id, company_id)` | Not present in the reviewed initial schema; identified as a gap in the audit. | Add a unique constraint in 004 before event FKs. |
| `company_memberships(user_id, company_id)` | Migration 001 defines a unique key on `(user_id, company_id)`. | Valid actor/company target. It proves membership-row existence, not active status; active authorization remains an application check. |
| `suppliers(id, company_id)` | Not established by the reviewed source excerpts/baseline. | **Unverified prerequisite.** The proposed `expenses(supplier_id, company_id)` FK cannot be created unless the referenced composite unique key exists. Confirm it in 001/schema; add only if missing. |
| `payments.sale_id` / `payments.purchase_id` | Existing global-ID FKs and a sale-or-purchase XOR check; no company-composite source FKs recorded. | Proposed composite FKs are valid in shape if referenced keys exist. The existing FKs and XOR must remain. |
| `income.sale_id` / `income.payment_id` | Existing global-ID FKs; no composite tenant keys recorded. | Proposed tenant FKs are valid in shape. New triple key/FK prevents event and income sale/payment pair mismatch when all relevant IDs are non-null. |
| `expenses.supplier_id` / `expenses.payment_id` | Existing global-ID FKs; no composite tenant keys recorded. | Proposed composite FKs close company-mismatch paths if supplier target key is confirmed. They do not prove the expense supplier corresponds to the purchase behind the payment. |
| `purchase_payment_events` | Migration 003 adds composite references to purchase, payment, expense, and membership, plus company/key uniqueness. | Design preserves its table, key scope, and service contract. It does not add a DB constraint proving that its three resource IDs represent the same payout. Keep that invariant covered by Purchase transaction/regression tests unless separately approved. |

Migration 002's receipt event remains a separate replay domain. Migration 003's purchase payment event remains keyed by `(company_id, idempotency_key)`. The proposed financial event key `(company_id, actor_user_id, idempotency_key)` does not collide with or replace either Purchase contract.

## 3. Foreign Keys, Uniqueness, and Soft-Delete Findings

### Foreign keys and referenced keys

- The event table's company FK, actor-membership FK, and resource FKs are correctly scoped by company. The actor FK to `(user_id, company_id)` is backed by the membership unique key.
- The new `income(id, company_id)` unique key is required and correctly placed before its use as an FK target.
- The `expenses(id, company_id)` target already exists from migration 003; do not duplicate it.
- The added payment sale triple key `(id, company_id, sale_id)` and income pair key `(id, company_id, sale_id, payment_id)` are valid PostgreSQL FK targets if created as unique constraints. They close the same-company-but-wrong-sale/pair gap in the `sale_create` and `sale_payment` event references.
- The proposed supplier/company FK is not verifiable until `suppliers(id, company_id)` is confirmed. The report therefore does not certify every FK as executable yet.
- The proposed `ON DELETE RESTRICT` clauses are appropriate for retaining replay/source history, but exact existing FK delete actions were not established in the reviewed evidence. Confirm them against migration 001 and verify normal application flows soft-delete rather than physically delete linked records. Adding `RESTRICT` may make physical deletion stricter even while retaining the old single-column FK.
- Pairwise tenant FKs do not guarantee all cross-reference semantics. The revised Sales triple FKs cover sale/payment/income identity. The Purchase payment event and expense supplier/purchase association still rely on the existing source service's atomic writes and tests.

### Unique indexes and archived rows

The proposed indexes:

```sql
CREATE UNIQUE INDEX ... ON income (company_id, payment_id)
WHERE payment_id IS NOT NULL;
CREATE UNIQUE INDEX ... ON expenses (company_id, payment_id)
WHERE payment_id IS NOT NULL;
```

are valid PostgreSQL partial unique indexes. With no `deleted_at` predicate, they include active and soft-deleted rows while allowing multiple standalone rows where `payment_id IS NULL`. This is the recommended invariant: archiving a linked row does not make its source payment reusable.

However, `PHASE_10_OWNER_DECISIONS.md` still describes one active linked row per payment, and the historical data preflight does not explicitly say whether it checked archived links. Therefore:

- The all-row behavior is a technical recommendation, not an approved policy.
- Fresh duplicate checks must cover **all** `income` and `expenses` rows with non-null `payment_id`, regardless of `deleted_at`.
- Any duplicate blocks index creation; migration 004 must not silently reconcile or delete rows.

## 4. Idempotency Operation Validation

| Operation | Event reference check | Required transactional behavior | Finding |
|---|---|---|---|
| `sale_create` | Sale required; payment/income both absent or both present; expense absent. Revised triple FKs bind the pair to the sale. | Replay must encompass sale, sale items, inventory effects, optional initial payment/income, paid balance, audit, and stored response. | Shape is sound. Current Sales clients lack key retention; missing-key transition/cutoff is unresolved. |
| `sale_payment` | Sale, payment, and income required; expense absent. Revised triple FKs bind payment/income to the sale and each other. | Replay must avoid a second payment/income, balance change, number allocation, or audit write. | Shape is sound; current endpoint lacks durable replay and uses sale-first rather than company-first locking. |
| `manual_income_create` | Income required; sale, payment, and expense refs absent. | Create standalone income, audit and event atomically; Finance must not accept source IDs. | Event shape is sound. DB FKs do not prove the referenced income row itself is unlinked; service validation/test is required. |
| `manual_expense_create` | Expense required; sale, payment, and income refs absent. | Create standalone expense, audit and event atomically; Finance must not accept source IDs. | Event shape is sound. DB FKs do not prove the expense row itself is unlinked; service validation/test is required. |

The operation check allows a Sale with no initial payment and rejects a partial payment/income pair. The successful-status check (`200–299`), 1–128-character Purchase-compatible key check, 64-lowercase-hex request hash, and unique actor/company/key scope are consistent with the reviewed replay proposal.

Application code must include operation type, route/resource identity, normalized values, and canonicalization version in the hash; it must return `409` for same-key operation/resource/payload mismatch. Status plus JSONB value is replayable, but not byte-identical JSON formatting or response headers. This distinction must be accepted in the API contract.

## 5. Purchase Compatibility

The design correctly keeps `purchase_receipt_events` and `purchase_payment_events` intact. Migration 004 must not change Purchase key scope, key syntax, hash semantics, stored response behavior, or purchase client requirements. New source-table composite FKs are additive and do not alter the Purchase replay algorithm.

The regression gate must verify purchase receipt and payment exact replay, mismatch conflict, payment/expense pair, balance update, audit behavior, and company-row lock ordering. Any change to the purchase event table's own constraints or key scope is outside this design.

## 6. Transaction, Lock, and Migration Runner Review

- The existing runner is reported to use one transaction per migration, advisory locking, checksums, rollback on failure, and a production guard. The design uses no transaction-control SQL and does not use `CREATE INDEX CONCURRENTLY`.
- No 004-specific migration-runner validation currently exists. Before implementation, add/confirm a validation gate for the event table, constraints, and indexes, and verify that the offline validator accepts the SQL shape.
- The initial design's `NOT VALID` plus `VALIDATE CONSTRAINT` in the same migration transaction would not provide a shorter write-blocking window: acquired relation locks remain until the migration transaction commits. The design was updated to add validated FKs directly and require staging/lock measurement. If lower lock impact is required, a separately approved staged migration is needed.
- Unique constraints/indexes scan existing rows and can block writes; all-row payment-link indexes can fail on archived duplicates. FKs also scan/lock source tables. The migration runner's advisory lock serializes migrators but does not stop application traffic.
- Runtime idempotency and number allocation must use a consistent company-first lock order. Purchase payment already locks the company row; Sale creation does so for invoice numbering. Sale follow-up payment currently locks the sale row and allocates payment/income numbers via unlocked `MAX + 1`; its implementation must be changed before enabling durable replay/shared allocation, with deadlock and concurrency tests.
- A failed 004 should roll back all DDL and leave its checksum unapplied. Normal app rollback must retain event rows and constraints; use a separately approved forward migration to withdraw guarantees.
- A fresh isolated test-database preflight and migration run remain unperformed. The existing preflight's small counts are historical only.

## 7. Design Updates Made

`docs/PHASE_10_MIGRATION_004_FINAL_DESIGN.md` was updated to:

1. Add referenced composite identities for `payments(id, company_id, sale_id)` and `income(id, company_id, sale_id, payment_id)`.
2. Add triple FKs binding Sales event payment/income references to their sale and to each other.
3. Remove the misleading `NOT VALID`/same-transaction validation sequence and explain that the one-transaction migration holds locks until commit.
4. Record supplier key, archived duplicate preflight, existing delete actions, Purchase event relationship, and response-byte semantics as validation limitations.
5. Mark the migration **NOT READY TO CREATE** pending source confirmation and owner approval.

## 8. Remaining Blockers

Migration 004 is **not ready to be created** until all of the following are resolved:

1. Confirm exact referenced unique constraints in migrations 001–003/current schema, especially `suppliers(id, company_id)`, and ensure proposed triple keys do not duplicate existing constraints.
2. Confirm current FK delete actions and physical-delete behavior before adding `ON DELETE RESTRICT`.
3. Run a fresh read-only all-row duplicate check including soft-deleted payment links, and cross-company source-link checks on the isolated migration-test database. Stop for reconciliation if any conflict exists.
4. Record owner approval for broad existing-source composite-FK hardening and all-row (including archived) payment-link uniqueness; both remain pending in the owner decision document.
5. Record whether all four event operations and actor-scoped keys are approved for launch.
6. Approve Sales client key generation/retention and the legacy missing-key release/cutoff policy. The cutoff date is unset; immediate enforcement would break current clients.
7. Accept status-plus-JSON-value replay semantics, or separately specify byte-identical body/header requirements.
8. Add/confirm 004-specific migration-runner validation, then complete isolated-database migration validation and Purchase/Sales concurrency, replay, and rollback tests before implementation approval. Do not use production for tests.

## 9. Final Readiness

**NOT READY TO CREATE OR APPLY MIGRATION 004.** This report validates the proposal's general PostgreSQL design and identifies additional Sales pair constraints, but schema-key/delete-action confirmation, a fresh archived-row preflight, owner decisions, and isolated test validation are still required.

No migration was created or applied, no database was accessed, and no application code was changed. Stop here pending design review and explicit approval.
