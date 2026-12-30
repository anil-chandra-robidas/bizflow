# BizFlow ERP - Phase 10 Foreign-Key Delete Policy Review

**Review date:** 2026-12-15
**Scope:** Migration 001-003 financial/source FKs and the proposed Migration 004 design
**Status:** NO-GO for creating Migration 004

> **2026-12-16 superseding status clarification:** The later isolated PostgreSQL 19 validation is now documented in `docs/PHASE_10_FK_DELETE_POLICY_VALIDATION.md` and `docs/PHASE_10_MIGRATION_004_READINESS_FINAL.md`. Synthetic FK/delete-policy checks were executed in a disposable PostgreSQL 19 cluster. They do **not** constitute execution of Migration 004 DDL or migration-runner validation. Migration 004 has not been created; its DDL and runner validation remain **NOT RUN**, all owner decisions remain pending, and Migration 004 remains **NO-GO**.

**Validation status:** Isolated PostgreSQL validation completed in a private PostgreSQL 19 cluster on loopback port 55432, separate from `bizflow_erp`. Migration 001–003 were applied unchanged in database `bizflow_phase10_test`. Migration 004 was not created or applied.

**Latest verified evidence:**

- Existing simple `SET NULL` FKs null only the nullable source ID and preserve `company_id`.
- Composite `SET NULL` with `(payment_id, company_id) -> (id, company_id)` causes a `NOT NULL` violation when deleting the parent payment.
- Composite `RESTRICT` and `NO ACTION` both block deletion of a referenced parent in the tested schema shape.
- Composite `(payment_id, company_id)` insertion rejects a cross-company mismatch.
- A partial unique index over `(company_id, payment_id) WHERE payment_id IS NOT NULL` rejects duplicate active/archived fixture rows.
- A failed DDL transaction rolls back the first table and leaves no `rollback_probe_004` relation.

## 1. Existing Foreign-Key Inventory

The inspected DDL in `database/migrations/001_initial_schema.sql` and `003_purchase_payment_events.sql` establishes the following behavior.

| Child table | Column(s) | Parent | Existing ON DELETE | ON UPDATE | Tenant shape |
|---|---|---|---|---|---|
| `payments` | `sale_id` | `sales(id)` | `RESTRICT` | `NO ACTION` | Single column |
| `payments` | `purchase_id` | `purchases(id)` | `RESTRICT` | `NO ACTION` | Single column |
| `income` | `sale_id` | `sales(id)` | `SET NULL` | `NO ACTION` | Single column |
| `income` | `payment_id` | `payments(id)` | `SET NULL` | `NO ACTION` | Single column |
| `expenses` | `supplier_id` | `suppliers(id)` | `SET NULL` | `NO ACTION` | Single column |
| `expenses` | `payment_id` | `payments(id)` | `SET NULL` | `NO ACTION` | Single column |
| `payments` | `(recorded_by, company_id)` | `company_memberships(user_id, company_id)` | `RESTRICT` | `NO ACTION` | Composite |
| `income` | `(recorded_by, company_id)` | `company_memberships(user_id, company_id)` | `RESTRICT` | `NO ACTION` | Composite |
| `expenses` | `(recorded_by, company_id)` | `company_memberships(user_id, company_id)` | `RESTRICT` | `NO ACTION` | Composite |
| `purchase_receipt_events` | `(purchase_id, company_id)` | `purchases(id, company_id)` | `RESTRICT` | `NO ACTION` | Composite |
| `purchase_payment_events` | `(purchase_id, company_id)` | `purchases(id, company_id)` | `RESTRICT` | `NO ACTION` | Composite |
| `purchase_payment_events` | `(payment_id, company_id)` | `payments(id, company_id)` | `RESTRICT` | `NO ACTION` | Composite |
| `purchase_payment_events` | `(expense_id, company_id)` | `expenses(id, company_id)` | `RESTRICT` | `NO ACTION` | Composite |

Relevant parent identities already present:

- `sales(id, company_id)` unique
- `purchases(id, company_id)` unique
- `payments(id, company_id)` unique
- `expenses(id, company_id)` unique from Migration 003
- `suppliers(id, company_id)` unique in Migration 001
- `company_memberships(user_id, company_id)` unique

`income(id, company_id)` is absent and would need to be added for event references.

## 2. Delete-Policy Conflict

The proposed source-link composite FKs use `ON DELETE RESTRICT`, while existing links to nullable income/expense columns use `ON DELETE SET NULL`:

- deleting a sale can currently null `income.sale_id`;
- deleting a payment can currently null `income.payment_id` and `expenses.payment_id`;
- deleting a supplier can currently null `expenses.supplier_id`.

Adding a composite `(sale_id, company_id)` or `(payment_id, company_id)` `RESTRICT` FK beside these simple FKs would block the delete instead of preserving the established nulling behavior. It is therefore not behavior-preserving.

A composite `SET NULL` FK cannot preserve the separate existing semantics while `company_id` is `NOT NULL`: PostgreSQL applies the composite action to both FK columns, which would attempt to null `company_id`. Making `company_id` nullable would weaken tenant ownership and is not acceptable.

Consequently, adding broad composite source FKs with `RESTRICT` beside existing nullable simple `SET NULL` FKs is not the recommended design.

## 2.1 PostgreSQL Composite `SET NULL` Behavior

PostgreSQL foreign-key DDL does not provide a column-level subset for referential actions. For:

```sql
FOREIGN KEY (payment_id, company_id)
REFERENCES payments (id, company_id)
ON DELETE SET NULL
```

the `SET NULL` action applies to both constrained referencing columns. Because `company_id` is `NOT NULL`, `company_id` cannot be nulled; the proposed composite FK cannot preserve the existing `payment_id`-only nulling semantics.

No column-specific syntax equivalent to `ON DELETE SET NULL (payment_id)` exists in PostgreSQL foreign-key constraints.

## 3. Composite-FK Analysis

### Event references

Event rows should use `ON DELETE RESTRICT` for historical replay references. Deleting a referenced sale, payment, income, expense, or membership must be prevented as long as a replay event exists. Normal application behavior should archive/soft-delete these records instead of physically deleting them.

Composite event FKs are the appropriate tenant check:

- `(actor_user_id, company_id) -> company_memberships(user_id, company_id)`
- `(sale_id, company_id) -> sales(id, company_id)`
- `(payment_id, company_id) -> payments(id, company_id)`
- `(income_id, company_id) -> income(id, company_id)`
- `(expense_id, company_id) -> expenses(id, company_id)`

The membership FK proves membership exists in the event company. Active membership remains a request-time authorization decision.

For Sales event precision, triple keys are also valid:

- `payments(id, company_id, sale_id)` can bind a payment to one sale;
- `income(id, company_id, sale_id, payment_id)` can bind income to the exact sale/payment pair.

These additions prevent same-company but wrong-sale/wrong-payment associations. `income(id, company_id)` is a required schema prerequisite.

### Policy comparison

| Policy | Composite-FK delete result | Tenant isolation | Replay/historical suitability | Recommendation |
|---|---|---|---|---|
| `SET NULL` | PostgreSQL attempts to set every constrained column to `NULL`; cannot null required `company_id` and does not provide a payment-only column list | Would conflict with existing `NOT NULL company_id` and is unusable as proposed | Not suitable for event references; existing simple source links must remain unchanged | Reject for composite source FKs |
| `RESTRICT` | Blocks physical parent deletion if a matching child is present | Strongest database tenant and replay protection | Suitable for event references and for currently `RESTRICT` payment-to-sale/purchase links | Use for event references; do not add alongside nullable source `SET NULL` links |
| `NO ACTION` | Blocks deletion immediately for a standard constraint, or at commit if deferred; unlike `SET NULL`, it does not detach the child | Stronger than a single-ID FK, but same blocking class as `RESTRICT` for practical deletes | Suitable for event references when deferred checks are intentionally designed | Not the recommended source-link policy |

For this schema, `RESTRICT` and ordinary `NO ACTION` are both blocking policies, not preservation policies. `NO ACTION` may be deferred only when explicitly declared `DEFERRABLE INITIALLY DEFERRED`; Migration 004 does not propose that behavior and it would not preserve current `SET NULL` source semantics.

### Existing source links

Composite source-link FKs can be considered separately:

- `(sale_id, company_id) -> sales(id, company_id)` for payments and income
- `(purchase_id, company_id) -> purchases(id, company_id)` for payments
- `(payment_id, company_id) -> payments(id, company_id)` for income and expenses
- `(supplier_id, company_id) -> suppliers(id, company_id)` for expenses

These would strengthen future cross-company writes, but the proposed `RESTRICT` policy conflicts with the existing nullable `SET NULL` links. The source-link scope must not be silently changed inside Migration 004.

## 4. Tenant Isolation

Tenant isolation is preserved by:

1. Composite event FKs that include `company_id`.
2. Actor membership FKs that verify `(actor_user_id, company_id)`.
3. The event key scope `(company_id, actor_user_id, idempotency_key)`.
4. Existing source-module transactions and company locks.
5. No event, replay, or source row is permitted to reference a resource from another company.

Composite event FKs do not remove the need for application authorization. Membership activation/suspension must be checked at request time, because historical replay rows must remain readable while a later membership is inactive or removed.

## 5. Historical Records and Replay Integrity

The safest replay design is append-only and forward-only:

- event rows store successful status and JSON response value;
- event rows use `RESTRICT` so the replay identity cannot outlive referenced source rows;
- physical deletion of replayed financial rows is prohibited;
- normal archive/soft-delete behavior remains unchanged;
- Purchase Migration 002/003 tables and key scopes remain untouched;
- partial unique indexes for income/expense `payment_id` apply to all rows, including archived rows.

The all-row payment-link uniqueness policy is valid for preventing reuse of a historical mirror, but it remains owner-pending and must be tested against the complete target data before migration creation.

## 6. Schema Changes Required

Migration 004 may safely contain the replay/event and tenant-strengthening objects below, subject to owner approval and isolated validation:

- add `income(id, company_id)` unique identity;
- add `payments(id, company_id, sale_id)` unique triple identity for Sales event precision;
- add `income(id, company_id, sale_id, payment_id)` unique triple identity for Sales event precision;
- create `financial_write_events` with actor, operation, key, hash, status, JSONB, and source references;
- add composite event FKs with `ON DELETE RESTRICT`;
- add partial unique indexes for one income/expense row per non-null payment per company across all lifecycle states;
- add lookup indexes for event resource references.

### SQL proposal only

The following is a proposal for event-reference tenant constraints only. It is not a migration and must not be authored as an executable 004 until the remaining owner decisions and isolated validation are complete.

```sql
ALTER TABLE income
    ADD CONSTRAINT uq_income_id_company UNIQUE (id, company_id);

ALTER TABLE payments
    ADD CONSTRAINT uq_payments_id_company_sale
    UNIQUE (id, company_id, sale_id);

ALTER TABLE income
    ADD CONSTRAINT uq_income_id_company_sale_payment
    UNIQUE (id, company_id, sale_id, payment_id);

ALTER TABLE financial_write_events
    ADD CONSTRAINT fk_financial_write_events_actor_membership
    FOREIGN KEY (actor_user_id, company_id)
    REFERENCES company_memberships (user_id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE financial_write_events
    ADD CONSTRAINT fk_financial_write_events_payment_company
    FOREIGN KEY (payment_id, company_id)
    REFERENCES payments (id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE financial_write_events
    ADD CONSTRAINT fk_financial_write_events_income_company
    FOREIGN KEY (income_id, company_id)
    REFERENCES income (id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE financial_write_events
    ADD CONSTRAINT fk_financial_write_events_expense_company
    FOREIGN KEY (expense_id, company_id)
    REFERENCES expenses (id, company_id)
    ON DELETE RESTRICT;
```

For income/expense source rows, preserve the existing simple FKs:

```sql
-- Existing semantics remain unchanged:
-- income.sale_id          REFERENCES sales(id) ON DELETE SET NULL
-- income.payment_id       REFERENCES payments(id) ON DELETE SET NULL
-- expenses.supplier_id    REFERENCES suppliers(id) ON DELETE SET NULL
-- expenses.payment_id     REFERENCES payments(id) ON DELETE SET NULL
```

Do not propose or execute a composite source FK with `ON DELETE SET NULL`, because PostgreSQL cannot set only `payment_id` or `supplier_id` in a composite constraint.

The source-link hardening inventory is not included by this recommendation. Before any later migration changes source FKs, explicitly choose and implement one of these policies:

| Alternative | Outcome | Assessment |
|---|---|---|
| Preserve existing simple FKs, application-soft-delete only | Existing `SET NULL` behavior remains; cross-company writes remain controlled by service logic. | Safest compatibility baseline, but less database-native tenant enforcement. |
| Replace nullable simple links with composite `RESTRICT` FKs | Prevents cross-company links and physical deletions, but changes current delete behavior and can block established operations. | Requires explicit owner/API decision and reconciliation. |
| Composite FK `SET NULL` plus restructuring | PostgreSQL also attempts to null the tenant column; cannot be used while `company_id` is `NOT NULL`. | Not technically safe without unacceptable tenant-column changes or a custom trigger design. |

## 7. Recommended Design

**Recommended:** Defer broad source-link composite-FK changes and create a future 004 only for replay/event integrity and event-reference tenant enforcement.

For this 004 candidate:

- preserve existing payment/sale/purchase `RESTRICT` and income/expense/supplier `SET NULL` actions;
- do not add composite source FKs that change delete semantics;
- add only composite FKs on the new event table;
- retain the Purchase 002/003 event tables unchanged;
- enforce source-link and same-payout semantics in originating service transactions;
- add the Sales triple keys/FKs and event reference shapes to close same-source mismatches;
- keep all replay guarantees forward-only and retain event rows.

If database-native enforcement of existing source relationships is required, it should be owner-approved separately in a later migration after delete semantics are resolved and soft-delete behavior is enforced. It must not be bundled into 004 as an assumed compatibility change.

## 8. Alternatives

1. **No broad 004:** strongest compatibility, but leaves existing source links vulnerable to cross-company direct writes.
2. **Event-only 004 (recommended):** strongest replay and event tenant guarantees with no delete-policy behavior change.
3. **Broad source hardening in 004:** strongest database tenant protection, but changes existing delete behavior and is unsafe without owner approval.
4. **Composite SET NULL:** invalid with a required `company_id` and can only be made workable by nullable tenant columns or custom trigger logic; neither is recommended.

## 9. Final Readiness Decision

**NO-GO** for creating Migration 004 at this time.

The delete-policy conflict can be resolved by narrowing 004 to event-only tenant integrity and excluding source-link policy changes. However, 004 remains blocked until owner decisions, live all-row validation, isolated PostgreSQL DDL validation, and migration tests are completed.

The isolated validation requirement could not be satisfied in this environment. Docker is installed but its daemon is unavailable, and no PostgreSQL executable or test database is configured. This report therefore stops at static DDL evidence and SQL policy design; it does not claim runtime delete or rollback validation.
