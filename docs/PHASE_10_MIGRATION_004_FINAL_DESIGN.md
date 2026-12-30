# BizFlow ERP - Migration 004 Final Design Review

**Status:** Design proposal under validation; Migration 004 was not created or applied  
**Target:** `database/migrations/004_financial_write_events.sql`  
**Safety:** No source, schema, migration, seed, configuration, or database was changed. No database was accessed and no test capable of writing to a database was run.

## 1. Decision Summary

This design proposes one additive, forward-only migration to store exact successful replay responses for four new operation types and strengthen company integrity on existing financial source links. It preserves the Purchase event tables and their existing `(company_id, idempotency_key)` scope unchanged.

Technical choices made for this proposal:

- Payment-to-income/expense uniqueness applies to **all rows, including soft-deleted rows**. A source payment may have at most one corresponding income/expense record for its entire lifetime.
- Existing source foreign keys remain in place; add composite tenant foreign keys alongside them. This avoids needing to drop/rename existing constraints and ensures future writes cannot cross company boundaries.
- Replay identity is `UNIQUE (company_id, actor_user_id, idempotency_key)`. Reuse for another operation or payload is a conflict, not a second event.
- Store successful response status and JSON value in the same transaction as the business and audit writes. Retain the event indefinitely unless a separately approved retention policy is introduced.
- Composite foreign keys enforce tenant consistency of each reference. Same-source semantics among multiple references (for example that an event's payment and income belong to the same sale) remain service-level invariants and require integration tests; pairwise tenant FKs alone do not prove that relationship.

This is a technical proposal, not owner approval. Product decisions about whether all four operations are launch requirements, Sales key rollout/cutoff, and broader Finance scope remain open in Section 10.

## 2. Schema Facts and Relationship Review

The existing schema/migration and Phase 10 source reviews establish:

- Migration 001 defines the financial/source tables. `payments` has `(id, company_id)` identity, unique company payment numbers, and a sale-or-purchase target check. Its sale/purchase foreign keys are not company-composite.
- `sales` and `purchases` expose company-scoped composite identity used by existing event references.
- `income` has company-scoped number uniqueness and optional `sale_id`/`payment_id`, but lacks `UNIQUE (id, company_id)`.
- Migration 003 adds `UNIQUE (id, company_id)` to `expenses`; `expenses` has optional `supplier_id`/`payment_id`.
- The existing `payments.sale_id`, `payments.purchase_id`, `income.sale_id`, `income.payment_id`, `expenses.supplier_id`, and `expenses.payment_id` links are ordinary single-column foreign keys, not all company-composite FKs.
- Migration 002 and 003 event records use company-composite references and company-scoped keys. Migration 003's purchase payment event includes purchase, payment, expense, and membership references.
- Sales create and follow-up payment currently have no durable request replay record. Purchase receipt/payment replay behavior is already implemented and must remain unchanged.

The read-only preflight report found no tested existing source-link mismatch, but it does not establish that all historical data is semantically correct. A fresh read-only preflight on the isolated migration-test database is required before validating this design; any duplicate or mismatch blocks migration pending reconciliation.

## 3. Proposed SQL Design

The following is the proposed SQL shape, not an executable migration artifact. Names and referenced keys must be checked against the actual 001-003 DDL before implementation. Existing single-column FKs are retained; the composite FKs below are additional.

### 3.1 Referenced composite identities

The referenced unique keys required by the design are:

| Referenced table | Required key | Availability |
|---|---|---|
| `sales` | `(id, company_id)` | Existing schema identity |
| `purchases` | `(id, company_id)` | Existing schema identity |
| `payments` | `(id, company_id)` | Existing schema identity |
| `payments` | `(id, company_id, sale_id)` | Add in 004 to make sale-event payment identity provable |
| `income` | `(id, company_id)` | Add in 004 |
| `income` | `(id, company_id, sale_id, payment_id)` | Add in 004 to bind a sale event to its exact mirrored income/payment pair |
| `expenses` | `(id, company_id)` | Added by migration 003 |
| `company_memberships` | `(user_id, company_id)` | Existing unique membership key |
| `suppliers` | `(id, company_id)` | Confirm in migration 001; add this unique key in 004 only if it is absent |

```sql
ALTER TABLE income
    ADD CONSTRAINT uq_income_id_company UNIQUE (id, company_id);

ALTER TABLE payments
    ADD CONSTRAINT uq_payments_id_company_sale
    UNIQUE (id, company_id, sale_id);

ALTER TABLE income
    ADD CONSTRAINT uq_income_id_company_sale_payment
    UNIQUE (id, company_id, sale_id, payment_id);
```

If `suppliers(id, company_id)` is not already backed by a unique constraint/index, add the corresponding composite unique key before adding the supplier FK below. Do not add a redundant second unique index if migration 001 already provides it.

### 3.2 Source relationship tenant constraints

Add these constraints without dropping the existing global-ID foreign keys. The referenced composite keys must exist before these constraints are added.

```sql
ALTER TABLE payments
    ADD CONSTRAINT fk_payments_sale_company
    FOREIGN KEY (sale_id, company_id)
    REFERENCES sales (id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE payments
    ADD CONSTRAINT fk_payments_purchase_company
    FOREIGN KEY (purchase_id, company_id)
    REFERENCES purchases (id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE income
    ADD CONSTRAINT fk_income_sale_company
    FOREIGN KEY (sale_id, company_id)
    REFERENCES sales (id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE income
    ADD CONSTRAINT fk_income_payment_company
    FOREIGN KEY (payment_id, company_id)
    REFERENCES payments (id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE income
    ADD CONSTRAINT fk_income_payment_sale
    FOREIGN KEY (payment_id, company_id, sale_id)
    REFERENCES payments (id, company_id, sale_id)
    ON DELETE RESTRICT;

ALTER TABLE expenses
    ADD CONSTRAINT fk_expenses_supplier_company
    FOREIGN KEY (supplier_id, company_id)
    REFERENCES suppliers (id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE expenses
    ADD CONSTRAINT fk_expenses_payment_company
    FOREIGN KEY (payment_id, company_id)
    REFERENCES payments (id, company_id)
    ON DELETE RESTRICT;
```

The existing `payments` target XOR check remains authoritative and unchanged. These FKs enforce that each referenced row belongs to the same company; source services must additionally ensure that a payment and its mirrored income/expense refer to the same logical source transaction.

### 3.3 Payment-link uniqueness and soft deletion

Use unique partial indexes for non-null links, with **no `deleted_at` predicate**:

```sql
CREATE UNIQUE INDEX uq_income_company_payment_all
    ON income (company_id, payment_id)
    WHERE payment_id IS NOT NULL;

CREATE UNIQUE INDEX uq_expenses_company_payment_all
    ON expenses (company_id, payment_id)
    WHERE payment_id IS NOT NULL;
```

These indexes include archived rows. Archiving a source-linked row does not free its payment link for reuse; otherwise a later writer could create a second historical mirror for the same payment. Manual rows with `payment_id IS NULL` remain unrestricted by these indexes. Preflight must group all rows, regardless of `deleted_at`.

### 3.4 Event table, keys, checks, and foreign keys

```sql
CREATE TABLE financial_write_events (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id      BIGINT NOT NULL,
    actor_user_id   BIGINT NOT NULL,
    operation_type  VARCHAR(32) NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    request_hash    CHAR(64) NOT NULL,
    response_status SMALLINT NOT NULL,
    response_body   JSONB NOT NULL,
    sale_id         BIGINT,
    payment_id      BIGINT,
    income_id       BIGINT,
    expense_id      BIGINT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_financial_write_events_company_actor_key
        UNIQUE (company_id, actor_user_id, idempotency_key),

    CONSTRAINT chk_financial_write_events_operation
        CHECK (operation_type IN (
            'sale_create',
            'sale_payment',
            'manual_income_create',
            'manual_expense_create'
        )),
    CONSTRAINT chk_financial_write_events_key
        CHECK (
            idempotency_key <> ''
            AND LENGTH(idempotency_key) BETWEEN 1 AND 128
            AND idempotency_key ~ '^[A-Za-z0-9._~-]+$'
        ),
    CONSTRAINT chk_financial_write_events_hash
        CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT chk_financial_write_events_status
        CHECK (response_status BETWEEN 200 AND 299),
    CONSTRAINT chk_financial_write_events_reference_shape
        CHECK (
            (
                operation_type = 'sale_create'
                AND sale_id IS NOT NULL
                AND expense_id IS NULL
                AND ((payment_id IS NULL) = (income_id IS NULL))
            )
            OR
            (
                operation_type = 'sale_payment'
                AND sale_id IS NOT NULL
                AND payment_id IS NOT NULL
                AND income_id IS NOT NULL
                AND expense_id IS NULL
            )
            OR
            (
                operation_type = 'manual_income_create'
                AND sale_id IS NULL
                AND payment_id IS NULL
                AND income_id IS NOT NULL
                AND expense_id IS NULL
            )
            OR
            (
                operation_type = 'manual_expense_create'
                AND sale_id IS NULL
                AND payment_id IS NULL
                AND income_id IS NULL
                AND expense_id IS NOT NULL
            )
        ),

    CONSTRAINT fk_financial_write_events_company
        FOREIGN KEY (company_id)
        REFERENCES companies (id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_actor_membership
        FOREIGN KEY (actor_user_id, company_id)
        REFERENCES company_memberships (user_id, company_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_sale_company
        FOREIGN KEY (sale_id, company_id)
        REFERENCES sales (id, company_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_payment_company
        FOREIGN KEY (payment_id, company_id)
        REFERENCES payments (id, company_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_payment_sale
        FOREIGN KEY (payment_id, company_id, sale_id)
        REFERENCES payments (id, company_id, sale_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_income_company
        FOREIGN KEY (income_id, company_id)
        REFERENCES income (id, company_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_income_sale_payment
        FOREIGN KEY (income_id, company_id, sale_id, payment_id)
        REFERENCES income (id, company_id, sale_id, payment_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_expense_company
        FOREIGN KEY (expense_id, company_id)
        REFERENCES expenses (id, company_id)
        ON DELETE RESTRICT
);
```

`company_memberships(user_id, company_id)` proves that the actor belongs to the event's company. It intentionally does not prove that the membership is still active today: authorization is checked at request time, and historical replay records must survive later membership suspension/removal. Application authorization must require active membership before reading or creating events.

Operation reference shapes:

| Operation | Required references | Null references |
|---|---|---|
| `sale_create` | `sale_id`; either both `payment_id` and `income_id`, or neither | `expense_id`; optional payment/income pair when no initial payment was taken |
| `sale_payment` | `sale_id`, `payment_id`, `income_id` | `expense_id` |
| `manual_income_create` | `income_id` | `sale_id`, `payment_id`, `expense_id` |
| `manual_expense_create` | `expense_id` | `sale_id`, `payment_id`, `income_id` |

The checks/FKs enforce supported operations, required IDs, valid tenant membership, and valid tenant-owned referenced rows. The additional triple keys/FKs require a Sales event's payment and income IDs to match its `sale_id` and each other. They cannot establish that a `manual_income_create` event points to an unlinked income row. The service transaction must enforce that manual/source distinction. The Purchase payment event schema is left unchanged; its payment/expense/purchase semantic association remains guaranteed by the existing Purchase service transaction and regression tests.

### 3.5 Lookup indexes

The unique event key already supports scoped idempotency lookup. Add resource indexes for event-to-record inspection and FK delete checks:

```sql
CREATE INDEX idx_financial_write_events_company_sale
    ON financial_write_events (company_id, sale_id)
    WHERE sale_id IS NOT NULL;

CREATE INDEX idx_financial_write_events_company_payment
    ON financial_write_events (company_id, payment_id)
    WHERE payment_id IS NOT NULL;

CREATE INDEX idx_financial_write_events_company_income
    ON financial_write_events (company_id, income_id)
    WHERE income_id IS NOT NULL;

CREATE INDEX idx_financial_write_events_company_expense
    ON financial_write_events (company_id, expense_id)
    WHERE expense_id IS NOT NULL;
```

No separate actor/key or company/key index is required: the unique index on `(company_id, actor_user_id, idempotency_key)` is the lookup and concurrency guard. Do not add an event-retention index until a retention policy is approved.

## 4. Replay and Retention Contract

1. Authenticate, authorize, establish active company/membership, validate the request, normalize it, and calculate the versioned canonical SHA-256 hash before writing.
2. In one transaction, lock the company row first, then look up `(company_id, actor_user_id, idempotency_key)`.
3. If operation and hash match, return the persisted `response_status` and `response_body`; do not allocate numbers, repeat business/audit writes, or create another event.
4. If the scoped key exists but operation/hash/resource identity differs, return `409` without mutation.
5. If absent, perform all business/source/stock/balance and audit writes; then insert the event with the successful response. Commit before sending the response.
6. On a uniqueness race, roll back and re-read the winning event. Replay only an exact matching operation/hash; otherwise return `409`. Surface other database errors.

The stored replay unit is the successful HTTP status plus JSON response value. JSONB preserves the JSON value, not original whitespace/key ordering or arbitrary response headers; this matches the existing Purchase event storage model. If “exact” is intended to mean byte-for-byte body and selected headers, that is an API contract change and must be approved before implementation.

Retain events and response bodies indefinitely while replay safety is promised. No expiry, purge, or backfill is proposed. All referenced rows and memberships use `ON DELETE RESTRICT`; normal application flows soft-delete/archive business rows and do not physically remove replay identities.

## 5. Migration Validation and Transaction Requirements

Before authoring/executing SQL:

- Verify actual migration 001–003 constraint/index names and all referenced unique keys, especially `suppliers(id, company_id)` and whether any proposed composite unique key already exists under a different name.
- Run fresh read-only preflight on the isolated migration-test database. Check all non-null income/expense payment links, including soft-deleted records, for duplicate `(company_id, payment_id)` groups.
- Check cross-company mismatches for payment→sale/purchase, income→sale/payment, expense→supplier/payment, and purchase event→purchase/payment/expense.
- Stop on any conflict; do not repair, deduplicate, backfill, or rewrite rows in 004.
- Confirm offline validator compatibility with the chosen SQL, constraints, and no transaction-control statements.

Use the existing migration runner's advisory lock, checksum tracking, and one-transaction-per-migration behavior. Do not use `CREATE INDEX CONCURRENTLY` inside that transaction. Source-table FKs should be added as validated constraints after the read-only preflight; this avoids carrying redundant unvalidated constraints and validation steps in the single migration transaction. New-table FKs are validated at table creation because the table is empty. Migration validation must assert the event table, operation/key/hash/status/reference checks, event uniqueness, required pairwise and triple composite FKs, source-link unique indexes, and the income/payment composite identities. A migration failure must roll back all 004 DDL and leave its checksum unapplied.

## 6. Lock and Operational Impact

- The migration runner's advisory lock serializes migration runners; it does not prevent application writes from conflicting with schema DDL.
- Adding `UNIQUE (id, company_id)` and building the two payment-link unique indexes scans their tables and requires locks that can block writes. The unique indexes also fail if any duplicate exists, including archived links under this policy.
- Adding and validating FKs in one transactional migration scans existing rows and holds the required table locks until commit. `NOT VALID` would not shorten that lock window if validation remains in the same migration transaction; a split migration/maintenance strategy would need separate approval.
- Adding FKs and validating them does not rewrite financial business rows. Preserve the existing single-column FKs and payment XOR check.
- Event table creation and its indexes are small relative to the financial tables but still run transactionally under the migration lock.
- The prior report's small row counts are time-bound and are not a substitute for a fresh test-database validation or a production lock assessment.

The migration must first be tested on the guarded isolated database (`NODE_ENV=test`, `TEST_DATABASE_URL` with database name ending `_test`). Production and deployment are out of scope and prohibited for this task.

## 7. Rollback and Recovery

- A failed transactional 004 must leave all DDL unapplied. Verify this in the isolated test database by inducing a controlled failure in a disposable test run, not by altering production or shared data.
- Once deployed in a future separately approved release, normal application rollback must retain `financial_write_events`, its rows, source-link uniqueness, and tenant constraints. Dropping them would reopen duplicate/replay and cross-company integrity risks.
- Recover with an approved forward migration. A compensating migration that drops guarantees requires explicit approval and a documented decision to withdraw replay/integrity promises.
- Do not delete event rows as part of application rollback. Downgrading to code that ignores events restores duplicate-on-retry risk; mark affected operations non-replay-safe until compatible code returns.
- A production execution plan would require verified backup, lock window, measured index/FK behavior, and owner approval; none is approved or performed here.

## 8. Test Matrix

| Area | Required cases |
|---|---|
| Migration shape | Expected columns, PK, checks, all unique constraints/indexes, all composite FKs and referenced unique keys; checksum/status after success. |
| Source-link uniqueness | Duplicate payment link rejected for income/expense; archived link still blocks a second link; multiple null links remain allowed. |
| Tenant FKs | Same-company links accepted; cross-company payment/sale/purchase/supplier/income/expense links rejected; existing simple FKs and payment XOR remain intact. |
| Actor scope | Valid company membership accepted; non-member rejected; event remains readable/replayable after membership is later suspended (subject to normal request authorization). |
| `sale_create` | Sale with no initial payment; sale with payment/income pair; malformed partial pair rejected; exact retry returns original; mismatch conflicts. |
| `sale_payment` | Same sale/payment/income event refs; exact retry has no second payment, income, balance change, number, or audit; mismatched sale/payload conflicts. |
| `manual_income_create` | Only income ref; no source refs; exact retry and mismatch; standalone/source-linked semantics enforced by service. |
| `manual_expense_create` | Only expense ref; no source refs; exact retry and mismatch; standalone/source-linked semantics enforced by service. |
| Concurrency/atomicity | Same key concurrent requests create one result; different key writes allocate unique numbers; event, financial rows, stock/balance, and audit roll back together on injected failure. |
| Purchase regression | Existing 002 receipt and 003 payment key rules, hash behavior, response replay, lock order, and expense/payment effects unchanged. |
| Response/retention | Stored 2xx status and JSON value returned on replay; no expiry/purge; constraint prevents physical deletion of referenced business rows. |
| Compatibility | Sales missing-key policy tested only after owner approves a rollout/cutoff; Finance creates require a key from first release if approved. |

All integration/migration tests must target only the guarded isolated test database. Read-only tests may be run without a database only if they cannot invoke migration or data writes; none were needed for this design-only deliverable.

## 9. Purchase Migration 003 Preservation

Migration 004 must not alter, rename, drop, re-key, or repurpose `purchase_receipt_events` or `purchase_payment_events`. Preserve Purchase's current `(company_id, idempotency_key)` uniqueness, key format, canonical hash, stored response, event-to-purchase/payment/expense/membership composite references, transaction boundary, and client contract.

Adding tenant FKs to the underlying payment/expense source tables is an additive integrity hardening, not a change to the Purchase replay key scope. Purchase regression tests must prove that replay still returns the exact previously stored result and creates no second payment/expense pair.

## 10. Remaining Owner Decisions

The following remain unresolved in `PHASE_10_OWNER_DECISIONS.md` and must be explicitly recorded before implementation:

1. Approve/reject durable idempotency for all four operations and whether all four are required for the first Finance release.
2. Approve the proposed actor-scoped key scope for Sales/Finance; Purchase remains unchanged.
3. Approve the Sales client compatibility option, release coordination, exact cutoff date, and stale-client response.
4. Approve the source-module ownership and Finance manual-only boundary, including the reserved `Inventory Purchase` treatment.
5. Approve broad composite-FK hardening of existing payment/source relationships in 004 rather than event-table-only tenant constraints.
6. Approve the all-lifecycle uniqueness policy for payment-linked income/expenses, including archived rows. This design recommends it; the owner decision matrix currently leaves active-only versus all-row scope open.
7. Approve indefinite event/response retention until a future retention policy is designed.
8. Confirm API semantics that define exact replay as status plus JSON value (not byte-identical body/headers).
9. Confirm migration backup, lock window, and forward-recovery policy before any later production authorization.

Accounting scope, P&L deferral/labels, and roadmap order remain separately pending and are not resolved by this migration design. This document is a design deliverable only. **Do not create or apply Migration 004 until this design is reviewed and explicitly approved.**

## 11. Validation Findings

The design review found no intrinsic PostgreSQL syntax error in the proposed operation checks, `JSONB` response storage, key/hash checks, or pairwise/triple composite-FK pattern, provided each referenced key exists. The following validation findings require correction/confirmation before the design can be considered migration-ready:

- **Referenced key not yet verified:** the proposal's `expenses.supplier_id` composite FK requires a unique `(id, company_id)` target on `suppliers`. The baseline and preflight evidence do not establish that exact key. Confirm it in migration 001/current schema; add it only if absent.
- **Historical archived-link coverage:** the earlier preflight reports do not conclusively state that duplicate link checks included soft-deleted income/expense rows. This design's all-row uniqueness requires a fresh read-only check over every row.
- **Same-sale identity was underconstrained:** pairwise `(id, company_id)` FKs alone permit a same-company event to reference a sale, payment, and income that belong to different sale-payment pairs. The proposed payment/income triple unique keys and triple FKs above close that Sales event/link gap. These additional keys must also be checked against actual 001–003 definitions before SQL is authored.
- **Purchase event pair identity:** migration 003 enforces tenant membership of the purchase, payment, and expense references separately; it does not, from the documented DDL, prove that all three IDs represent the same payout. Migration 004 deliberately does not alter the Purchase replay table. Preserve its behavior and verify this source-level association in Purchase service regression tests; an extra cross-reference constraint would require a separately reviewed scope decision.
- **Deletion semantics:** adding `ON DELETE RESTRICT` composite FKs alongside existing simple FKs is additive but may make physical deletion stricter. Verify existing FK delete actions and confirm linked financial/source records are only soft-deleted; retain `RESTRICT` for historical replay references unless a different deletion policy is explicitly approved.
- **Transaction lock window:** the migration runner wraps each migration in one transaction. Adding and validating FKs in that transaction means table locks persist to commit; `NOT VALID` plus `VALIDATE` in the same transaction would not deliver a shorter application-write block. The design now uses validated FKs and requires measured lock assessment; if the lock window is unacceptable, split/stage the migration only after approval.
- **Response exactness:** JSONB replays the stored JSON value and status, not byte-identical JSON formatting or response headers. This matches the Purchase storage pattern but must be accepted as the meaning of “exact replay.”

**Validation verdict: NOT READY TO CREATE.** The actual `suppliers` composite key and existing delete actions, all-row duplicate preflight, and owner approvals for the migration's source-link scope and archived-row uniqueness policy remain prerequisites. No application source or database was changed in this validation.
