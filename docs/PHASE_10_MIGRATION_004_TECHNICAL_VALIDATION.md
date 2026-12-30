# BizFlow ERP - Migration 004 Final Technical Validation

**Review date:** 2026-12-14  
**Final verdict:** **NO-GO — Migration 004 must remain unapplied**  
**Scope:** Read-only live PostgreSQL catalog/data checks and static comparison against the current Migration 004 proposal.  
**Safety:** Live queries ran in an explicit `READ ONLY` transaction against `bizflow_erp`; the transaction was rolled back. No rows/schema were changed. No migration was created/applied, no application source was modified, and no deployment/dependency action occurred.

> **2026-12-16 superseding status clarification:** This report is historical evidence as of 2026-12-14. Later validation documents record that isolated PostgreSQL 19 synthetic FK/delete-policy checks were performed on 2026-12-15. Those synthetic checks do not equal execution of Migration 004 DDL or migration-runner validation. Migration 004 remains uncreated; DDL and runner validation remain **NOT RUN**; and the migration remains **NO-GO**.

## 1. Executive Summary

The read-only live catalog check confirms that `suppliers(id, company_id)` is already unique, so the supplier composite target key is available. It also confirms the exact source-FK actions and shows a material conflict in the current Migration 004 proposal:

- `payments.sale_id` and `payments.purchase_id` currently use `ON DELETE RESTRICT`.
- `income.sale_id`, `income.payment_id`, `expenses.supplier_id`, and `expenses.payment_id` currently use `ON DELETE SET NULL`.
- The proposal adds composite FKs with `ON DELETE RESTRICT` while retaining those existing single-column `SET NULL` FKs. The composite `RESTRICT` constraints would block deletes that the current schema permits by nulling the source link. This is a behavior change and cannot be treated as compatible without an explicit decision.

The all-row duplicate query found no duplicate non-null payment links, and the live data currently contains no archived income/expense rows linked to payments. The six tested company/source relationship checks returned zero mismatches. These results clear only the queried snapshot and do not resolve the owner policy conflict or substitute for isolated PostgreSQL validation.

## 2. Inspection Method and Scope

- Read the Phase 10 design, prior validation report, readiness report, and implementation baseline.
- Queried `pg_constraint` and `pg_index` catalog metadata for source tables and related replay tables to verify referenced unique keys and existing FK actions.
- Executed duplicate and cross-company checks inside `BEGIN READ ONLY` on `bizflow_erp`; verified `transaction_read_only = on` and the database identity before running checks; rolled back the read-only transaction.
- No isolated PostgreSQL test connection is configured in the environment (`TEST_DATABASE_URL` is absent). `psql` is unavailable. Migration 004 does not exist, and applying any migration is prohibited by this task, so no isolated migration execution or DDL validation was performed.

The live database reports migrations 001–003 as applied in the prior read-only preflight. Existing source audit excerpts and the live catalog were used for this design comparison; no source file or schema change was made.

## 3. Actual Schema Findings

### Composite unique keys and indexes

| Key/index | Live catalog result | Relevance |
|---|---|---|
| `uq_sales_id_company` | `UNIQUE (id, company_id)` | Available target for sale/company FKs. |
| `uq_purchases_id_company` | `UNIQUE (id, company_id)` | Available target for purchase/company FKs. |
| `uq_suppliers_id_company` | `UNIQUE (id, company_id)` | Confirmed; proposed supplier/company FK has a valid target. |
| `uq_payments_id_company` | `UNIQUE (id, company_id)` | Available target for payment/company FKs. |
| `uq_expenses_id_company` | `UNIQUE (id, company_id)` | Present from migration 003. |
| `income(id, company_id)` | No composite unique key; `income_pkey(id)` exists | Must be added for event/company references. |
| `payments(id, company_id, sale_id)` | No exact triple unique key found | Must be added if the proposed sale/payment triple FK is retained. |
| `income(id, company_id, sale_id, payment_id)` | No exact four-column unique key found | Must be added if the proposed event pair FK is retained. |
| `company_memberships(user_id, company_id)` | `uq_company_memberships_user_company` exists | Valid target for event actor/company membership. |
| Payment-linked income/expense unique indexes | None found | New all-row partial unique indexes remain necessary if approved. |

Other relevant number constraints are present: `uq_payments_company_number`, `uq_income_company_number_active`, and `uq_expenses_company_number_active`. These do not replace payment-link uniqueness.

### Existing FK actions

Live catalog inspection shows the following financial/source FKs; every listed FK has `ON UPDATE NO ACTION`.

| Child reference | Existing FK | Current `ON DELETE` |
|---|---|---|
| `payments.sale_id → sales.id` | `payments_sale_id_fkey` | `RESTRICT` |
| `payments.purchase_id → purchases.id` | `payments_purchase_id_fkey` | `RESTRICT` |
| `income.sale_id → sales.id` | `income_sale_id_fkey` | `SET NULL` |
| `income.payment_id → payments.id` | `income_payment_id_fkey` | `SET NULL` |
| `expenses.supplier_id → suppliers.id` | `expenses_supplier_id_fkey` | `SET NULL` |
| `expenses.payment_id → payments.id` | `expenses_payment_id_fkey` | `SET NULL` |
| `payments.recorded_by, company_id → company_memberships(user_id, company_id)` | `fk_payments_recorded_by_membership` | `RESTRICT` |
| `income.recorded_by, company_id → company_memberships(user_id, company_id)` | `fk_income_recorded_by_membership` | `RESTRICT` |
| `expenses.recorded_by, company_id → company_memberships(user_id, company_id)` | `fk_expenses_recorded_by_membership` | `RESTRICT` |
| Purchase event references to purchase/payment/expense/membership | Migration 003 composite constraints | `RESTRICT` |

The source FKs remain single-column except the recorder/membership links and existing Purchase event links. The proposed composite source FKs use `ON DELETE RESTRICT`; for the four current `SET NULL` links, that would change delete behavior. A composite `(nullable_id, company_id)` FK cannot preserve ordinary `ON DELETE SET NULL` semantics on PostgreSQL 14 by nulling only the nullable ID: the default composite action would also null the `NOT NULL company_id`. The existing simple FK and a new composite `RESTRICT` FK would jointly block the delete instead of nulling the ID.

## 4. Payment-Link and Cross-Company Query Results

The duplicate query grouped every row with non-null `payment_id`; it did **not** filter on `deleted_at`.

| Table | Rows with non-null payment link | Archived linked rows | Duplicate `(company_id, payment_id)` groups | Rows in duplicate groups |
|---|---:|---:|---:|---:|
| `income` | 2 | 0 | 0 | 0 |
| `expenses` | 1 | 0 | 0 | 0 |

Thus, no archived payment links existed in this live snapshot. The all-row policy produces no existing conflict in the queried data. It remains a policy/owner approval issue and should be rechecked immediately before any separately approved migration.

| Cross-company relationship checked | Mismatches |
|---|---:|
| `payments.sale_id → sales` | 0 |
| `payments.purchase_id → purchases` | 0 |
| `income.sale_id → sales` | 0 |
| `income.payment_id → payments` | 0 |
| `expenses.supplier_id → suppliers` | 0 |
| `expenses.payment_id → payments` | 0 |

These are read-only snapshot checks. They do not prove semantic duplicates are absent or establish that a payment and its mirrored expense/income always reference the same source transaction.

## 5. Migration 004 Design Comparison

### Confirmed compatible pieces

- The supplier composite target exists; do not add another supplier unique index.
- The new `income(id, company_id)` key is required and absent.
- `expenses(id, company_id)`, `payments(id, company_id)`, `sales(id, company_id)`, `purchases(id, company_id)`, and membership `(user_id, company_id)` keys exist.
- The proposed unique payment-link indexes with only `WHERE payment_id IS NOT NULL` include archived rows and allow multiple null links. Live duplicate preflight returned no groups.
- The event table's actor/company FK shape is supported by the membership unique key. It checks membership existence, not active status; authorization must still check active membership.
- The proposed event key scope `(company_id, actor_user_id, idempotency_key)` is separate from Purchase's existing `(company_id, idempotency_key)` and does not replace it.
- Migration 003's purchase replay table and its company-scoped key behavior must remain unchanged.

### Incompatible or unverified pieces

1. **Delete-action incompatibility:** New `RESTRICT` source FKs conflict with the current `SET NULL` actions on income/expense links. Decide whether to preserve existing nulling behavior, intentionally prohibit physical deletes, or use a separately reviewed mechanism that preserves both tenant integrity and current behavior. Do not retain both incompatible actions and call it behavior-preserving.
2. **Triple keys:** The payment and income triple unique constraints do not exist; adding them is structurally valid but must be covered by isolated DDL validation and checked against the actual migration definitions before authoring.
3. **Manual operation semantics:** Event-row shape checks do not prove the referenced income/expense row is actually standalone. The Finance service must enforce this.
4. **Purchase same-payout semantics:** Existing 003 composite FKs prove company ownership of each event reference, not necessarily that payment/expense/purchase IDs form the same payout. Keep the existing Purchase service transaction and regression coverage authoritative unless a separate constraint change is approved.
5. **Current clients:** Sales create/payment have no replay key handling or durable events. Making keys mandatory immediately can break existing clients; the compatibility window and cutoff remain unresolved.
6. **Response replay:** JSONB plus status replays the JSON value, not byte-identical body formatting or headers. Confirm this contract before implementation.

## 6. Isolated Validation, Transaction Safety, and Rollback

**Isolated PostgreSQL validation was not run.** There is no `TEST_DATABASE_URL` in the available environment, and no test database was provisioned. The safety rules prohibit applying migrations, so it would be incorrect to claim that the proposed DDL was executed or validated against an isolated schema.

After explicit design approval, the isolated validation plan is:

1. Provision a disposable database with a name ending `_test`; verify `NODE_ENV=test`, the exact target DB name, and a connection distinct from `bizflow_erp`.
2. Apply only migrations 001–003 to that disposable DB using the approved runner; inspect catalog keys/actions and load synthetic fixtures.
3. Check all-row duplicate links and cross-company references using read-only queries before testing the candidate DDL.
4. Validate 004 only after it is separately authored and approved. Exercise composite FKs, delete behaviors, uniqueness for active and archived links, operation-shape checks, replay/mismatch/concurrency, and Purchase regression.
5. In a separate disposable fixture/run, induce a controlled migration failure and verify the runner transaction leaves no partial objects and no applied checksum. Do not use shared/live data.

The existing migration runner is reported to use an advisory lock, checksum tracking, one transaction per migration, and rollback on failure. `CREATE INDEX CONCURRENTLY` is incompatible with that transaction model. Unique indexes and FK validation can block application writes; locks persist until commit. The runner's advisory lock serializes migrators but does not stop app traffic.

Normal application rollback must retain event rows, event table, and integrity guarantees. Use a reviewed forward migration only if the owner explicitly withdraws a guarantee. A migration failure test was not run; production backup/lock/deployment work remains out of scope.

## 7. Final Verdict

**NO-GO.** The supplier key and live data checks are clear, but the current proposed `ON DELETE RESTRICT` composite FKs change established `SET NULL` behavior. Owner decisions remain pending, and isolated PostgreSQL validation was not performed. Migration 004 must remain unapplied and must not be created until the delete policy and other owner decisions are resolved, the design is corrected, and the isolated validation/failure matrix passes.
