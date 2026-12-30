# BizFlow ERP - Phase 8 Risk Remediation Plan

**Status:** Planning only
**Scope:** Remediation of risks identified in `docs/PHASE_8_QA_REPORT.md`
**Related documents:** `docs/PHASE_8_IMPLEMENTATION_PLAN.md`, `docs/NEXT_PHASE_IMPLEMENTATION_PLAN.md`
**Implementation authorization:** Not granted
**Migration execution:** Not authorized
**Application code/database data changes:** Not authorized

## 1. Remediation Objectives

This plan closes four Phase 8 risks without changing unrelated modules:

1. Supplier-payment replay protection
2. Payment/expense number-generation concurrency
3. Goods-receive product lock ordering
4. Frontend goods-receive retry-key retention

The baseline remains native parameterized PostgreSQL, `pg` transactions, and no ORM.

## 2. Risk 1 - Supplier-Payment Replay Protection

### Root cause

`POST /api/purchases/:id/payments` has no persisted payment-request identity. The purchase row lock serializes concurrent payments and the overpayment check prevents the paid balance from exceeding the PO total, but it does not prevent two independent successful retries from creating two payments and two matching expenses.

The UI loading state suppresses only visible double-clicks. It cannot identify a timeout, proxy retry, or browser retry as the original request.

### Database solution

Add a forward migration, proposed as `003_purchase_payment_events.sql`.

The migration should add `purchase_payment_events` with:

- `id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
- `company_id BIGINT NOT NULL`
- `purchase_id BIGINT NOT NULL`
- `payment_id BIGINT NULL`
- `expense_id BIGINT NULL`
- `created_by BIGINT NOT NULL`
- `idempotency_key VARCHAR(128) NOT NULL`
- `request_hash CHAR(64) NOT NULL`
- `response_status SMALLINT NOT NULL`
- `response_body JSONB NOT NULL`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW`
- Unique `(company_id, idempotency_key)`
- Composite FK `(purchase_id, company_id)` to `purchases(id, company_id)`
- Composite FK `(payment_id, company_id)` to `payments(id, company_id)`
- Composite FK `(expense_id, company_id)` to `expenses(id, company_id)`
- Composite FK `(created_by, company_id)` to `company_memberships(user_id, company_id)`

Before the expense composite FK can be created, migration `003_purchase_payment_events.sql` must add
`CONSTRAINT uq_expenses_id_company UNIQUE (id, company_id)` to `expenses`. `payments` already
has `uq_payments_id_company`, so its composite `(payment_id, company_id)` FK is supported.
This migration is tenant-integrity work, not a backfill or data rewrite.

No event row should be considered committed until the payment, expense, purchase balance update, and activity log are committed. Store `payment_id` and `expense_id` only after those rows are inserted.

No backfill is possible from existing payments: historical rows cannot prove whether duplicate payment requests or intentional separate payments were submitted. Start replay protection at migration deployment for new requests.

### API solution

Require `Idempotency-Key` on `POST /api/purchases/:id/payments`.

Header rules:

- Required
- 1-128 characters
- Match `[A-Za-z0-9._~-]+`
- No silent whitespace trimming
- Same key is company-scoped

Canonical payload hash should include:

- Purchase ID
- Amount in an exact decimal string
- Payment method
- Reference number, normalized to `null` or trimmed text
- Notes, normalized to `null` or trimmed text

The hash must use server-derived canonical JSON and SHA-256, not raw request bytes or a client-provided hash.

Behavior:

- Existing key plus matching hash: return the stored status/body and make no writes.
- Existing key plus mismatched hash: return `409`.
- Missing key: `400`.
- New key: run the existing payment transaction and store event/payment/expense/PO/audit updates atomically.
- New key concurrent with the same key: serialize on the purchase lock and/or enforce the company/payment-event unique key, then re-read the winning event before returning.

The exact replay response should contain the original payment, paid amount, payment status, and outstanding balance. Do not replay dynamic unrelated headers.

### Transaction and concurrency requirements

The payment transaction must:

1. Lock the tenant company row first.
2. Lock the tenant purchase row with `FOR UPDATE`.
3. Validate company, supplier, cancelled state, amount, and outstanding balance.
4. Check the payment event after both locks.
5. Generate payment and expense numbers.
6. Insert `payments`.
7. Insert `expenses`.
8. Update `purchases.paid_amount` and `payment_status`.
9. Insert the activity log.
10. Insert `purchase_payment_events`.
11. Commit atomically.

The company lock serializes number generation and prevents concurrent payment requests in the same company from racing. It must be acquired before any `MAX(...) + 1` number query.

The purchase lock also prevents concurrent requests for the same PO from observing stale outstanding balance.

### Targeted automated tests

Add tests covering:

- Missing, blank, malformed, and over-128-character keys return `400`.
- Sequential exact replay creates one payment, one expense, one event, and one audit log.
- Exact replay returns exactly the original status and response body.
- Same key with a different amount, method, reference, or notes returns `409`.
- Same key reused across two POs returns `409`.
- Two concurrent identical requests produce exactly one payment/expense/event.
- Two concurrent different-payload requests produce one accepted result and one `409`.
- Concurrent payments on different POs generate distinct payment numbers and expense numbers.
- Overpayment and cancelled-PO rejection leave no event or ledger artifacts.
- Failure after a later payment insert/update/expense insert rolls back the event and all related mutations.
- Cross-company key reuse does not collide and returns tenant isolation behavior.

### Acceptance criteria

- One logical payment request produces at most one `payments` row and one `expenses` row.
- Exact retries return the original response and leave payment, expense, PO, event, and audit state unchanged.
- Key reuse with changed canonical payload returns `409`.
- No key reuse crosses companies or POs.
- Concurrent payments never reuse a number or overpay a PO.
- Payment/event/expense/PO/audit writes commit or roll back together.

## 3. Risk 2 - Payment/Expense Number Concurrency

### Root cause

`generateNumber()` uses `MAX(...) + 1` in separate payment and expense sequences without a company row lock. Concurrent payment transactions can calculate the same next number and rely on a unique index only as a failure mechanism.

The unique constraints are useful as final guards but do not guarantee deterministic success under concurrent submissions.

### Database/API solution

No new sequence table is required for the baseline.

Retain the existing format and enforce the safer transaction sequence:

- Lock `companies.id = $companyId FOR UPDATE`.
- Query only active, company-scoped rows matching the current year.
- Generate the next `PAY-YYYY-NNNN`.
- Generate the next `EXP-YYYY-NNNN`.
- Insert payment and expense using those numbers.
- Preserve existing unique indexes.

This should also be applied to all number types that may run concurrently in payment and PO transactions. At minimum:

- Supplier payments: `PAY-*`
- Supplier expenses: `EXP-*`
- PO numbers: already uses company locking and should remain consistent

No migration is required for this risk alone.

The existing partial unique constraints remain final guards.

### Transaction and concurrency requirements

- Acquire the company lock before `MAX(...) + 1` for any number.
- Lock the company once per payment transaction.
- Do not lock after number generation.
- Keep number generation and its related inserts in the same transaction.
- Keep payment and expense numbers in the same transaction.
- Preserve the existing year-based sequence format.

### Targeted automated tests

Add tests for:

- Two concurrent supplier payments on different POs in one company generate unique payment numbers.
- Two concurrent supplier payments generate unique expense numbers.
- Concurrent payment and PO creation on the same company do not duplicate `PO-*` or `PAY-*`.
- Concurrent exact replay requests do not generate new numbers.
- Concurrent mismatched-key requests do not consume numbers.
- Transaction rollback after a payment number collision leaves no orphaned number or state.

### Acceptance criteria

- Every committed payment and expense has a unique company-scoped number.
- Concurrent payment calls consistently commit with distinct numbers instead of 23505 retries.
- Retried identical requests do not consume a second number.
- No existing number format or migration-history convention changes.

## 4. Risk 3 - Goods-Receive Lock Ordering

### Root cause

Full receiving follows purchase-item-ID order and partial receiving follows client purchase-item/payload order. Products are therefore locked in an order that is not guaranteed to be ascending `product_id`.

Cross-module stock operations such as sales or adjustments may lock products in another order. Different lock orders can deadlock for POs containing multiple products.

### Database/API solution

No schema migration is required.

Add a deterministic lock sequence:

1. Lock the tenant purchase by `id + company_id FOR UPDATE OF p`.
2. Lock all tenant purchase items in ascending purchase-item ID or ascending product ID.
3. Validate all remaining quantities before stock writes.
4. Collect unique target product IDs.
5. Sort product IDs ascending.
6. Lock each product by `id + company_id FOR UPDATE` in sorted order.
7. Re-read/validate stock while locks are held.
8. Apply stock updates and ledger inserts.

Do not rely on `ORDER BY` alone inside a multi-row `FOR UPDATE` query as the concurrency guarantee. Explicit application loops with sorted product IDs are clearer and reviewable.

Maintain existing tenant/composite joins and `deleted_at` checks.

### Transaction and concurrency requirements

- All receive operations remain inside `withTransaction`.
- The PO lock must be acquired before purchase-item and product locks.
- Purchase-item locks must be in deterministic order.
- Product locks must be unique and ascending.
- The same product lock order must be used by all stock-mutating modules in scope.
- Replay lookup must occur after the PO/item locks but before stock mutation.
- The event insert and all stock mutations remain one commit.
- Partial receive may include only one quantity for each target line.
- Full receive may not trust client quantities.

### Targeted automated tests

Add tests for:

- PO containing products 300, 100, 200 uses product lock acquisition in ascending ID order.
- Simultaneous receive and sale on the same PO products do not produce lock inversion.
- Simultaneous receive and inventory adjustment do not oversupply or deadlock.
- Full receive of a multi-line PO creates exact ledger rows and reconciles stock.
- Partial receive followed by full receive increments stock/received quantities once and stops at ordered quantity.
- Concurrent exact replay on a multi-line PO creates one event and no duplicate ledger rows.
- Deadlock-aborted test retries the whole receive under the same idempotency key and returns the original result.

A targeted lock-order test may use PostgreSQL transaction timing/barriers in the test database, not production/development data.

### Acceptance criteria

- Product lock acquisition is ascending `product_id` for every receive path.
- No receive or stock-mutating path deadlocks solely due to reversed lock order.
- Full/partial receive remains stock and ledger exact.
- Duplicate/concurrent replay leaves quantities and ledgers unchanged.
- Stock reconciliation equals the sum of purchase, sale, adjustment, and opening movements.

## 5. Risk 4 - Frontend Receive-Retry-Key Retention

### Root cause

The receive modal generates `crypto.randomUUID()` inside the submit handler. Every invocation creates a new key.

This breaks retry semantics after timeout, network failure, proxy replay, page revisit, or repeated form submission. The backend cannot correlate a retry to the original logical receive if the UI changes the key.

### Frontend solution

Retain one key for each logical receive submission:

- Create a key in component state/ref when the receive modal opens for a new submission.
- Use `crypto.randomUUID()`.
- Keep the key unchanged for all retries of the same payload.
- Attach it unchanged to `Idempotency-Key`.
- Send the same canonical quantities on retries.
- Disable submit while the request is in flight.
- If the modal closes without a confirmed result, retain or invalidate the key deterministically:
  - On confirmed success or exact server replay: reset key for the next submission.
  - On cancellation before submission: discard key.
  - On confirmed 409 mismatch/key reuse: discard and require a fresh key/new payload.
  - On timeout/network failure before a known response: retain key and payload for explicit retry.
- Do not generate a new key on `receiveAll` changes or quantity edits unless the logical submission intentionally starts over.
- If quantity changes after a network result is unknown, require a fresh key and payload to prevent accidental reuse.
- Reset receive Redux/detail state on company switch and logout.

The frontend must not attempt its own stock mutation or construct server totals.

### API interaction requirements

- Missing key remains `400`.
- Timeout: keep the key and allow one explicit retry.
- Exact replay: render the original response and reload PO/detail state.
- `409` mismatch: show key reuse/payload mismatch and require editing/restarting.
- Validation `400` or `404`: retain or discard according to whether the payload changed; no new stock mutation occurred.

### Targeted automated tests

Add:

- Component test that opening/submitting creates one key and reusing the modal retains that key on retry.
- Test that changing receive quantities after an unknown response creates a new logical key or blocks retry until a fresh key is confirmed.
- Test that successful response resets/discards the key.
- Test that `receiveAll` and partial mode use the same key across network retry.
- Test that company switch/logout clears receive key state and quantities.
- Integration test that UI retries send identical key and canonical payload.
- Integration test that a timeout-equivalent first call plus replay call results in one stock/ledger mutation.

### Acceptance criteria

- One logical receive submission uses exactly one key until success/final mismatch.
- Network retry keeps the key unchanged.
- Payload changes start a fresh key or are blocked.
- No unconfirmed retry creates duplicate stock/ledger writes.
- Modal close/reopen, company switch, and logout do not leak keys or PO data across submissions.

## 6. Safe Integration-Test Database Strategy

The existing integration suite uses `NODE_ENV` and `DB_NAME` but does not currently enforce that tests cannot target `bizflow_erp`.

Every test run must satisfy all of the following:

1. Define a separate test database name, proposed `bizflow_erp_test`.
2. Configure test execution exclusively with `TEST_DATABASE_URL` or a test-specific `DB_NAME`.
3. Do not load `server/.env` values as a fallback for test database credentials.
4. At test startup, connect and read `current_database()`.
5. Abort immediately unless the database name is exactly `bizflow_erp_test` or an approved CI-generated test name.
6. Reject `bizflow_erp`, `bizflow_erp_prod`, and every production/staging name.
7. Require `NODE_ENV=test`.
8. Apply migrations only to the test database.
9. Never run integration tests against `DATABASE_URL` unless it points to an explicitly approved test database.
10. Print a redacted database identity before suite startup and do not print credentials.

Recommended guard implementation in planning terms:

```text
if NODE_ENV !== 'test': abort integration test startup
if TEST_DATABASE_URL is missing: abort
if current_database() == 'bizflow_erp': abort
if current_database() does not match approved test database allowlist: abort
```

Test database setup:

- Create `bizflow_erp_test` once by a database administrator or CI setup job.
- Apply `001_initial_schema.sql`, `002_purchase_receipt_events.sql`, and future `003_purchase_payment_events.sql` using the migration runner.
- Create test companies/users/roles/permissions through explicit fixtures.
- Use transaction savepoints or isolated company IDs for suites where cleanup is possible.
- Delete only fixture companies and their tenant-owned rows after tests.
- Do not use the migration runner's destructive rollback for the test database cleanup.
- If CI starts from a container, recreate the empty test database or restore a known test baseline.

No test cleanup must include:

- `bizflow_erp`
- User/environment fallback database values
- Live production or staging database URLs
- A wildcard or broad tenant delete without known test company IDs

Tests should verify migration history only in the test database and must fail if 001/002/003 have no applied records or have checksum drift.

## 7. Migration Plan

### Required

`003_purchase_payment_events.sql`

Must define:

- Payment event table
- Company-scoped idempotency-key uniqueness
- Canonical request hash
- Original status/body storage
- Composite tenant FKs
- Add `uq_expenses_id_company` so the expense event link can be a composite `(id, company_id)` FK
- Do not add or change purchase overdue behavior
- Optional payment/expense FKs
- Indexes for company/PO lookup
- Key/request-hash validation constraints

No existing payment or expense rows require backfill.

### Not required

- Goods-receive table migration beyond existing `purchase_receipt_events`
- Receive lock migration
- Frontend-only key migration
- Number-sequence table migration for the baseline

### Migration safeguards

- Name migration `003_purchase_payment_events.sql`.
- Use SQL-only DDL with no nested transaction statements.
- Update migration verification for the new table explicitly.
- Add checksum and status verification.
- Roll back on failure through the existing migration runner.
- Do not edit or reapply migration 002.

## 8. Phase 9 HR & Department Dependencies

Remediation work must not block Phase 9 if the Phase 9 scope is implemented after explicit approval, but Phase 9 depends on the same foundations:

### Authentication

- Bearer JWT validation
- `token_version` invalidation
- Active user checks
- Company-selection claims
- Live session re-validation

### Company membership

- Active `(user_id, company_id)` membership
- Active company validation
- Membership role lookup
- Company-scoped composite foreign keys

### RBAC

- Live role permissions
- `employees:read/create/update/delete`
- `departments:read/create/update/delete`
- Permission middleware on every route
- 403 for authenticated permission denial
- 404 for cross-company resources

### Audit logging

- Transactional `activity_logs`
- `company_id`
- `user_id`
- `action`
- `entity_type`
- `entity_id`
- `description`
- `old_values/new_values`
- Request IP and user-agent metadata where available

### Schema dependencies

- `employees`
- `departments`
- Circular deferred department-manager FK
- Active unique employee code/email
- Active unique department name/code
- Optional one-active-user-per-company employee link
- Soft deletion conventions

## 9. Recommended Implementation Sequencing

1. Add and verify a separate test database guard.
2. Add `003_purchase_payment_events.sql`.
3. Add payment event API and canonical hash behavior.
4. Lock company and PO rows before payment/expense numbering.
5. Add sorted purchase-item/product lock ordering to receive paths.
6. Update frontend receive-key lifecycle.
7. Add concurrent integration tests to the test database.
8. Add rollback and reconciliation tests.
9. Run migration status, complete backend suite, and frontend build.
10. Stop for explicit remediation implementation approval.

No Phase 9 work should begin until Phase 8 remediation acceptance is approved.

