# BizFlow ERP - Migration 004 Technical Readiness

**Review date:** 2026-12-14  
**Recommendation:** **NO-GO — do not create or apply Migration 004 yet**  
**Scope:** Static validation plus disposable PostgreSQL 19 synthetic validation; Migrations 001–003 were applied only to `bizflow_phase10_test`.  
**Safety:** Migration 004 was not created or applied. No live database records, application code, seeds, existing migration, or configuration were changed.

## 1. Schema Findings

The source/preflight records establish these relevant facts:

- Migration 003 adds `UNIQUE (id, company_id)` to `expenses`.
- Migration 003's purchase payment event has company-scoped key uniqueness and composite references to purchase, payment, expense, and company membership.
- `payments` has a composite `(id, company_id)` identity, unique company payment numbers, and a sale-or-purchase XOR check.
- `sales` and `purchases` provide company-scoped identities used by the existing event constraints.
- `income` lacks the `(id, company_id)` unique key required by the proposed event FK.
- The source links from payments/income/expenses to sale, purchase, supplier, and payment are described as simple/global-ID FKs rather than uniformly company-composite FKs.
- `company_memberships(user_id, company_id)` has the composite unique key needed by the event actor FK.
- The exact `suppliers(id, company_id)` unique key and exact `ON DELETE` actions on existing source FKs were not established in the reviewed source evidence. These must be checked directly in migration 001/current schema before SQL is authored.

The proposed design now identifies these additional referenced keys:

| Key | Purpose | Readiness |
|---|---|---|
| `income(id, company_id)` | Event tenant reference | Add in 004 if confirmed absent. |
| `payments(id, company_id, sale_id)` | Bind Sales payment reference to its sale | Add in 004 unless the same exact unique key already exists. |
| `income(id, company_id, sale_id, payment_id)` | Bind Sales income reference to its sale/payment pair | Add in 004 unless the same exact unique key already exists. |
| `suppliers(id, company_id)` | Expense supplier tenant FK target | **Unverified.** Add only if no equivalent unique constraint/index exists. |

No evidence indicates that Migration 003 needs modification. Do not duplicate its expense identity constraint or alter its event table/key scope.

## 2. Archived Payment-Link Findings

The historical preflight reports no duplicate candidates under their tested criteria, but the reports do not establish that every soft-deleted income/expense row was included. The final design recommends uniqueness across the whole row lifecycle:

```sql
CREATE UNIQUE INDEX ... ON income (company_id, payment_id)
WHERE payment_id IS NOT NULL;
CREATE UNIQUE INDEX ... ON expenses (company_id, payment_id)
WHERE payment_id IS NOT NULL;
```

Because neither index filters on `deleted_at`, archived links remain unique and cannot be reused. This policy is technically consistent with one mirror per source payment, but it is still pending owner approval; the owner-decision document describes active-row uniqueness.

**Archived-link audit result: NOT VERIFIED.** No new database query was run. Before migration creation, run read-only checks against the isolated migration-test database covering all rows, not just active ones:

```sql
SELECT company_id, payment_id, COUNT(*)
FROM income
WHERE payment_id IS NOT NULL
GROUP BY company_id, payment_id
HAVING COUNT(*) > 1;

SELECT company_id, payment_id, COUNT(*)
FROM expenses
WHERE payment_id IS NOT NULL
GROUP BY company_id, payment_id
HAVING COUNT(*) > 1;
```

Any returned group blocks the unique indexes. Do not delete, archive, merge, or rewrite records in Migration 004; obtain a separately approved reconciliation plan.

## 3. Foreign-Key Compatibility Matrix

The matrix separates the target relationship from the composite protection proposed by the design. “Target key confirmation” is a prerequisite; the exact existing delete actions were not confirmed.

| Child reference | Proposed composite FK | Required parent unique key | Evidence / blocker |
|---|---|---|---|
| `payments.sale_id, company_id` | `(sale_id, company_id) → sales(id, company_id)` | `sales(id, company_id)` | Existing sale FK is global-ID; confirm key and existing delete action. |
| `payments.purchase_id, company_id` | `(purchase_id, company_id) → purchases(id, company_id)` | `purchases(id, company_id)` | Existing purchase FK is global-ID; confirm key and existing delete action. |
| `income.sale_id, company_id` | `(sale_id, company_id) → sales(id, company_id)` | `sales(id, company_id)` | Existing sale FK is global-ID; confirm delete action. |
| `income.payment_id, company_id` | `(payment_id, company_id) → payments(id, company_id)` | `payments(id, company_id)` | Existing payment FK is global-ID; confirm delete action. |
| `income.payment_id, company_id, sale_id` | `(payment_id, company_id, sale_id) → payments(id, company_id, sale_id)` | Add/confirm payment triple key | Proposed additional source-pair integrity. |
| `expenses.supplier_id, company_id` | `(supplier_id, company_id) → suppliers(id, company_id)` | **Confirm/add** `suppliers(id, company_id)` | Unverified target key; do not author this FK until confirmed. |
| `expenses.payment_id, company_id` | `(payment_id, company_id) → payments(id, company_id)` | `payments(id, company_id)` | Existing payment FK is global-ID; confirm delete action. |
| Event actor | `(actor_user_id, company_id) → company_memberships(user_id, company_id)` | Existing membership unique key | Confirms membership row exists, not that it is currently active. Request authorization must check active membership. |
| Event sale/payment/income/expense refs | `(resource_id, company_id) → target(id, company_id)` | Sales, payments, income, expenses composite keys | `income` key must be added; expenses key comes from 003. |
| Event payment/sale | `(payment_id, company_id, sale_id) → payments(id, company_id, sale_id)` | Proposed payment triple key | Ensures a Sales event payment is for that sale. |
| Event income/sale/payment | `(income_id, company_id, sale_id, payment_id) → income(id, company_id, sale_id, payment_id)` | Proposed income triple key | Ensures the event's Sales income/payment pair matches. |
| Purchase payment event | Preserve existing 003 composite references | Existing purchase/payment/expense/membership keys | Preserve `(company_id, idempotency_key)` and existing API semantics. |

Adding composite FKs beside existing single-column FKs is valid if target unique keys exist. It strengthens physical-delete behavior when using `ON DELETE RESTRICT`; confirm actual 001 delete actions and verify linked records are normally soft-deleted. Pairwise company FKs alone do not prove that multiple same-company references belong to the same payout. The proposed Sales triple FKs close the sale/payment/income mismatch; Purchase event/payment/expense same-payout correspondence remains an existing service-transaction invariant unless separately approved for more schema work.

## 4. Migration SQL Validation Results

Static review of the proposed DDL finds:

- The event table's identity primary key, key/hash/status checks, operation allowlist, and operation-specific reference-shape check are structurally valid PostgreSQL.
- The `sale_create` check supports no initial payment or a complete payment/income pair; it rejects a partial pair. `sale_payment` requires sale/payment/income. Manual operations exclude source references in the event row.
- `JSONB` is consistent with existing Purchase event storage, but replay means original status plus the same JSON value—not byte-identical JSON formatting or response headers.
- The partial unique indexes with only `WHERE payment_id IS NOT NULL` correctly include archived records and allow multiple null links.
- The simple and triple composite FK shapes are valid only where the parent has an exact matching unique key. `suppliers(id, company_id)` and the existing source FK delete actions are unverified, so the proposed SQL is **not certified executable**.
- Manual-event operation checks do not prove that the referenced income/expense row is actually standalone. Application services must enforce this and tests must cover it.
- The final design adds triple keys/FKs for Sales event/payment/income identity, correcting the earlier same-company-but-wrong-sale gap.
- Migration 004-specific migration-runner validation does not currently exist in the recorded baseline. Add/confirm a schema validation gate for the event table, constraints, and indexes before implementation.

The proposed 004 SQL was not parsed or executed because Migration 004 does not exist. Synthetic PostgreSQL 19 DDL/delete/tenant/archive/rollback tests were run in a private disposable `_test` database; 004-specific migration validation remains not run.

## 5. Isolated PostgreSQL Validation Plan

After explicit design approval, validate only against a disposable, isolated PostgreSQL database whose name ends `_test`; never point a test at `bizflow_erp` or another production database.

1. Provision/reset an isolated test database through the approved test-environment process; use `NODE_ENV=test` and `TEST_DATABASE_URL` and verify the database name before any migration command.
2. Apply migrations 001–003 using the existing runner. Inspect catalog metadata for all referenced unique keys and FK delete actions, especially supplier identity and source FK names/actions.
3. Load synthetic fixtures only: valid same-company links; cross-company payment/source mismatches; archived and active duplicate payment links; valid actor membership; and each of the four event reference shapes.
4. Run read-only preflight SQL for every `payment_id` link regardless of soft-delete state and all source-company mismatches. Verify conflict cases block validation and no data repair occurs.
5. After SQL is approved and migration 004 is separately authored, validate constraints/indexes on the isolated DB. Test valid inserts, cross-company FK rejection, duplicate active/archived link rejection, multiple null links, and operation-shape checks.
6. Exercise `sale_create`, `sale_payment`, `manual_income_create`, and `manual_expense_create` through the guarded integration harness: exact retry, same-key payload/operation/resource mismatch (`409`), concurrent retries, and transactional rollback of business rows/audit/event.
7. Run Purchase 002/003 replay regression cases and verify existing key scope, hashes, response behavior, row effects, and lock order remain unchanged.

This plan is not execution approval. Migration 004 remains uncreated. The private disposable PostgreSQL cluster used for synthetic validation has been stopped and removed.

## 6. Migration Failure and Rollback Assessment

- The existing runner is reported to execute one migration per transaction with advisory locking/checksum tracking and rollback on failure. A failed 004 should leave all DDL unapplied and the migration checksum/status unchanged.
- Validate failure atomicity only in a disposable isolated test DB after 004 is authored: inject a controlled constraint failure in a dedicated fixture/run, then verify no partial 004 objects remain and the migration is still pending. Do not use production/shared data.
- Unique constraints/indexes scan existing rows and can block writes. Foreign keys also scan/lock source tables. In the single transaction, relation locks persist until commit; `NOT VALID` followed by validation in the same migration transaction does not shorten that window. Measure against representative test/staging data.
- Normal application rollback must retain `financial_write_events`, event rows, and uniqueness/FK guarantees. Use an approved forward migration only if the business explicitly withdraws replay/integrity guarantees.
- No production migration or deployment is authorized. A future production plan requires a verified backup, lock window, and separate approval.

## 7. Remaining Blockers

1. Inspect/confirm exact Migration 001 supplier composite key and source FK delete actions; update the SQL design with verified names/actions.
2. Run an all-row archived/active payment-link duplicate query and cross-company checks on the isolated migration-test database. Current reports are historical and do not establish archived-row coverage.
3. Obtain explicit owner approval for broad source-link composite-FK hardening and all-row uniqueness including archived links.
4. Obtain approval for all four replay operations, actor-scoped event keys, indefinite retention, and status-plus-JSON-value response semantics.
5. Resolve Sales client key generation/retention and the missing-key compatibility cutoff; current Sales endpoints/clients are not replay-safe and an immediate mandatory-key change may break legacy clients.
6. Add/confirm 004-specific migration-runner schema validation and execute the isolated PostgreSQL validation/failure/rollback matrix only after design approval.
7. Preserve Purchase migrations/events and confirm unchanged behavior with regression tests.

## 7.1 Updated Blocker Status from Isolated PostgreSQL 19 Validation

Verified in `bizflow_phase10_test`:

- Migrations 001–003 apply successfully to a private disposable PostgreSQL 19 cluster.
- Existing source-FK actions match the static catalog: payment/sale/purchase `RESTRICT`; income/payment/supplier/expense nullable links use `SET NULL`.
- Composite `SET NULL` with required `company_id` fails with `NOT NULL` violation.
- Composite `RESTRICT` and `NO ACTION` block parent deletion.
- Simple `SET NULL` preserves `company_id` and nulls only `payment_id`.
- Composite tenant mismatch insertion is rejected.
- All-row partial unique index shape rejects duplicate active/archived synthetic rows.
- Replay-style composite `RESTRICT` blocks parent deletion.
- A failed DDL transaction rolls back and leaves no relation.

Not verified and still blocking:

- Migration 004 has not been authored or executed.
- Replay application integration, concurrency, mismatch, and business/audit/event atomicity are not run.
- Existing live 001–003 row preflight in the private test database is empty for linked income/expense rows and cannot replace a real target snapshot.
- Migration checksum/status, runner validator, lock window, backup, and forward-fix behavior are not run.
- Owner decisions for operation scope, key scope, Sales cutoff, replay representation, retention, and payment-link lifecycle uniqueness remain pending.

## 8. Final Recommendation

**NO-GO. Migration 004 must remain unapplied and must not be created yet.** The current evidence does not verify the supplier composite target key, existing FK delete actions, or archived payment-link uniqueness. Owner decisions and isolated PostgreSQL validation are also still outstanding.

No live data was modified, no migration was created/applied, and no deployment or application source change was made.

## 8.1 Final GO/NO-GO

**NO-GO.** The delete-policy resolution is verified for synthetic PostgreSQL behavior and is now technically conclusive: preserve existing source FKs and use `RESTRICT` only for replay/event references. Isolated validation is available, but 004 remains uncreated and owner approval plus migration-specific validation, real target preflight, and application replay testing remain incomplete.
