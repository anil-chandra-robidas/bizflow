# BizFlow ERP - Phase 8 Post-Implementation QA Report

**Status:** QA review complete
**Scope:** Supplier Management, Purchase Orders, Goods Receiving, Supplier Payments, Inventory Ledger, and Receipt Idempotency
**Database:** `bizflow_erp`
**Implementation plan reviewed:** `docs/PHASE_8_IMPLEMENTATION_PLAN.md`
**No application code or database mutations were made during this QA pass.**

## 1. Executive Summary

Phase 8 has a valid implementation baseline and the reviewed core behaviors are present:

- Supplier CRUD and derived summaries are implemented.
- Purchase order creation uses server-derived product costs and company tax configuration.
- Full and partial receiving update received quantities, stock, and the purchase ledger transactionally.
- A receipt-event table and company-scoped idempotency key protect goods receipts from replay.
- Supplier payments update the purchase balance and create a matching expense in the same transaction.
- Tenant context, RBAC middleware, and cross-company route checks are consistently present.
- Migration `002_purchase_receipt_events.sql` is applied in migration history.

The implementation is not yet fully production-ready. The highest-priority gaps are payment duplicate-submit/idempotency, payment-number concurrency, receive product-lock ordering, and incomplete frontend replay-key retention/loading behavior.

## 2. Plan Compliance Review

| Plan requirement | Result | Notes |
|---|---|---|
| Supplier CRUD and summaries | Pass | List/detail/create/update/archive routes and derived payable summaries exist |
| Server-calculated PO totals | Pass | Unit cost uses `products.purchase_price`; tax uses `companies.default_tax_rate`; discount is server-validated |
| Full/partial receiving | Pass | Both modes update PO items, stock, ledger, status, and audit atomically |
| Mandatory `Idempotency-Key` | Pass | Receive validator and service both require and validate the key |
| Company-scoped replay uniqueness | Pass | Unique `(company_id, idempotency_key)` exists |
| Canonical payload hash | Pass | Server builds fixed JSON with PO ID, mode, and sorted item quantities |
| Original response storage | Pass | `response_status` and `response_body` are stored |
| Exact replay no mutation | Pass | Existing event returns stored status/body before mutation paths |
| Key mismatch HTTP 409 | Pass | Existing hash mismatch throws `409` |
| Purchase/item/product locks | Pass | PO and purchase items use `FOR UPDATE`; target products use `FOR UPDATE` |
| Payment through dedicated endpoint | Pass | PO creation forces `paid_amount = 0`; payments use `/payments` |
| No overdue purchase calculation | Pass | No verified overdue derivation or due-date source is used |
| Native parameterized SQL | Pass | Node `pg` with parameter placeholders is used |
| Frontend Stitch routes | Partial | Core Phase 8 pages exist, but loading/error/mobile behavior has gaps |

## 3. Migration Review

### Migration 002

`database/migrations/002_purchase_receipt_events.sql` defines:

- `purchase_receipt_events`
- Company, purchase, and membership foreign keys
- Unique `(company_id, idempotency_key)`
- Payload hash and key validation constraints
- HTTP success-status and JSON response storage
- Company/purchase audit index

`database/schema.sql` includes the same table in the canonical schema reference.

### Migration history

Read-only migration status returned:

- `001_initial_schema.sql`: APPLIED
- `002_purchase_receipt_events.sql`: APPLIED

The migration runner:

- Uses an advisory lock.
- Applies migrations transactionally.
- Records checksum and execution time.
- Rolls back DDL and migration-history inserts on failure.
- Includes a specific post-migration verification for `purchase_receipt_events`.

A forced-failure rollback probe from implementation verification removed both the temporary table and migration-history record. No migration or data mutation was executed during this QA pass.

## 4. Receipt Idempotency Review

### Confirmed behavior

1. The purchase is locked before replay lookup.
2. The purchase items are locked in deterministic item-ID order.
3. The event is queried by `(company_id, idempotency_key)`.
4. Exact hash retries read `response_status` and `response_body` and return without stock or ledger writes.
5. Mismatched payload hashes return `409`.
6. New events are inserted in the same transaction as PO quantities, product stock, inventory ledger rows, and activity logs.
7. Concurrent reuse of the same key on the same PO is serialized by the purchase-row lock.
8. Concurrent reuse across different POs has a unique-key fallback that re-reads the event and compares its canonical hash.

### Findings

**Medium/High: Concurrent lock ordering is not fully product-ID ordered**

Full receiving iterates purchase items in purchase-item-ID order and locks products encountered in that order. Partial receiving locks product rows in purchase-item payload order. This is not guaranteed to match ascending `product_id` order used by sales and stock-adjustment flows.

Risk: cross-module lock inversion can deadlock on POs containing multiple products when another operation locks products in a different order. PostgreSQL will resolve one transaction with a deadlock abort, but the receipt remains retryable. The implementation should sort and lock product IDs ascending before updating them.

**Medium: Frontend does not retain a receive idempotency key**

`PurchaseDetailsPage` creates `crypto.randomUUID()` inside every `receive()` invocation. A browser retry or re-submission can therefore use a new key and perform a new receive request.

Server replay is safe for repeated requests that reuse the same key, but the UI does not preserve one key across modal submit, timeout, page retry, or double submission. The key should be created once per submission session and retained until a confirmed server result.

**Medium: Partial receive test coverage is insufficient**

Existing tests prove sequential exact replay and stock/ledger uniqueness, but do not prove:

- Two simultaneous identical receive requests
- Two simultaneous same-key/different-payload requests
- Two simultaneous cross-PO requests using one key
- Full receive replay
- Activity-log replay
- Failure rollback after a later ledger/event insert

## 5. Supplier Payment QA

The payment transaction locks the PO, validates the tenant PO, rejects cancelled POs, recalculates the outstanding balance, creates `payments`, creates a matching `expenses` row, updates `purchases.paid_amount/payment_status`, and inserts an activity log in one transaction.

### Findings

**High: Supplier payment requests have no duplicate-submit replay protection**

Two independent HTTP retries of the same supplier-payment request can be treated as two separate payments unless application/HTTP behavior happens to suppress the second request. The PO lock makes concurrent requests serial and the second cannot overpay, but it can still create one legitimate payment row plus one additional duplicate payment/expense if the amount is within the outstanding balance.

The UI uses a loading state, but no payment idempotency key or database-backed payment event protects network retries.

**High: Payment and expense number generation is vulnerable to concurrent races**

`generateNumber()` derives the next number from `MAX(...) + 1` without holding a company-row lock. `recordPurchasePayment()` does not explicitly lock the company row before calling it.

The `payments` and `expenses` unique constraints detect a collision, but concurrent payment submissions on different POs can cause a transaction to fail rather than deterministically serialize and generate separate numbers.

The purchase PO number path is safe because it locks the company row before numbering. Payment and expense numbering need the same company-lock pattern.

**Pass: Expense/payment consistency**

For the tested payment path:

- Expense amount equals payment amount.
- Expense payment ID links to the just-created payment.
- Expense supplier ID matches the PO supplier.
- Both inserts share the payment transaction.
- The PO paid amount and status are updated in the same transaction.

**Open accounting risk**

The implementation uses `category = 'Inventory Purchase'` for supplier payouts as compatibility with seed data. The schema does not establish inventory-asset or accounts-payable accounting. It also does not add balancing ledger entries. This is explicitly not a verified accounting policy and must not be treated as double-entry accounting.

## 6. Inventory Ledger QA

The receive path:

- Derives `quantity_before` and `quantity_after` from locked product stock.
- Updates `products.stock_quantity`.
- Inserts positive `purchase_in` ledger rows.
- Sets `quantity_change`, `quantity_before`, and `quantity_after` consistently.
- Creates one ledger row per received line quantity.
- Uses the PO number as `reference_code`.
- Updates PO item received quantities.

### Findings

- Partial receipt exact replay is tested sequentially and the ledger count/total check passes.
- Full receiving is not covered by the reviewed test suite.
- Partial/final status derivation has no dedicated test for the final line reaching `received`.
- The existing inventory reconciliation endpoint compares product stock to the sum of all ledger movements and can detect drift, but Phase 8 tests do not assert reconciliation after a PO receipt.
- Ledger integrity is otherwise consistent with the existing append-only transaction constraints.

## 7. Tenant Isolation and RBAC QA

### Confirmed

- Authentication and active-membership middleware precede all new routes.
- `requireCompanyContext` derives tenant context from JWT/session data.
- `rejectClientCompanyOverride` rejects body/query/header company overrides.
- Supplier and purchase lookups include `company_id`.
- Composite supplier/PO/product joins are used where appropriate.
- Cross-company IDs return `404` rather than revealing resource ownership.
- Supplier and purchase mutations require the expected permission groups.
- Cancellation is additionally restricted to `purchases:delete`.
- Archive supplier checks active PO dependencies.
- Purchase payment and receipt operations require `purchases:update`.

### Findings

**Low/Medium: Supplier phone uniqueness is application-only**

There is no database unique phone index. Concurrent supplier creates can race after the application duplicate check.

**Low: Supplier update is PUT with replacement semantics**

The validator allows many fields to be optional but the implementation writes omitted contact fields as `NULL` and omitted status as `active`. This may overwrite existing values for a partial caller.

**Low: Expenses and payments lack composite purchase/supplier tenant FKs**

The implementation verifies tenant ownership in application queries and inserts. It does not hard-enforce same-company supplier/payment links through the existing schema. The Phase 8 transaction checks reduce risk but are not stronger than the database.

## 8. Frontend QA

### Passing

- Phase 8 routes replace placeholders.
- Route permissions are attached through `ProtectedRoute`.
- Supplier and purchase Redux state resets on company switch/logout.
- Supplier list/detail/create/edit, PO overview/list/create/detail pages exist.
- Full and partial receive UI exposes remaining quantities.
- Data uses server-authoritative responses for totals and balances.
- Desktop, tablet, and mobile classes are used on some core grids/tables.
- Loading states exist on detail/create/receive/payment actions.
- Error banners and modal/confirmation components are used.

### Gaps

**Medium: Missing fetch-error handling**

Supplier list, purchase overview, and purchase list do not all handle load failures consistently. Several pages do not expose an error banner or retry state.

**Medium: Mobile layout is incomplete**

Supplier and PO list pages rely on `DataTable` with overflow rather than explicit mobile cards. Purchase details and supplier details use responsive grids, but line-item tables remain horizontally scrollable.

**Low/Medium: Loading coverage is inconsistent**

Several overview/list fetches set local loading state inconsistently or have no visible loading UI. Initial route navigation can briefly render empty content.

**Medium: Receive submit key lifecycle**

The key is generated per submit call and is not retained in component state. This should be corrected before receiving retries are considered UX-safe.

**Medium: Supplier form update semantics**

Verify the frontend sends complete values on edit and the backend needs replacement semantics; a partial API caller can overwrite omitted fields.

## 9. Test and Build Results

### Backend

The complete suite was run during implementation verification before this read-only QA pass:

- 43 tests
- 43 passing
- 0 failing
- 6 suites

It included 5 Phase 8 integration tests covering:

- Supplier tenant isolation
- PO server pricing and duplicate-line rejection
- Missing idempotency key
- Sequential replay exactness
- Key mismatch `409`
- Stock and ledger uniqueness
- Payment overpayment rejection
- Supplier/purchase RBAC

The complete suite was not rerun during this QA pass because the current QA constraint prohibits database-record modification. This is a process constraint, not evidence of a test failure.

### Frontend

The production build passed:

- 611 modules transformed
- Vite build completed successfully
- No build-time errors

## 10. Remaining Accounting and Data-Integrity Risks

| Priority | Risk | Required follow-up |
|---|---|---|
| High | Supplier payment retries can create duplicate payment/expense rows | Add dedicated payment idempotency key or a database-backed payment event |
| High | Concurrent payment/expense number generation uses `MAX + 1` without company locking | Lock the company row before generating payment and expense numbers |
| Medium | Receive product lock ordering is not guaranteed by ascending product ID | Sort and lock products in ascending product-ID order across full/partial receive |
| Medium | Receive key is not retained in frontend submission state | Generate one key per logical receive submission and retain it for retries |
| Medium | Concurrent receive tests are missing | Add same-key/same-PO, same-key/cross-PO, and deadlock/retry tests |
| Medium | Full receive/final partial status/ledger reconciliation tests are missing | Add full receive and reconciliation acceptance tests |
| Medium | Supplier phone duplicate protection is raceable | Add a partial unique normalized-phone index or explicitly retain application-only risk |
| Medium | Payment and expense accounting classification is unverified | Obtain accounting sign-off before claiming inventory asset/AP semantics |
| Medium | Supplier PUT semantics may erase omitted fields | Add explicit complete replacement or partial PATCH contract |
| Low/Medium | Overview/list fetch error/loading behavior is inconsistent | Add retry/error/loading states to all list and overview pages |
| Low/Medium | Mobile card fallback is incomplete | Validate at 375px and add Phase 8 mobile cards where tables do not remain usable |
| Low | Purchase overdue status is unsupported | Do not implement overdue until a real due-date source exists |

## 11. QA Verdict

**Core Phase 8 behavior:** PASS

**Release readiness with known risks:** CONDITIONAL

Phase 8 should not be declared production-complete until the high-priority supplier-payment replay and number-generation issues are resolved and the receive lock/key lifecycle gaps are closed. The core PO and stock behavior is implemented safely for normal sequential receive flows and exact server replay.

