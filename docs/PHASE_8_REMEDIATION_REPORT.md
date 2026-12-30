# BizFlow ERP - Phase 8 Remediation Report

**Status:** Implemented and verified
**Scope:** Supplier-payment replay protection, number concurrency, receive lock ordering, and frontend retry-key lifecycle
**Database:** Migration applied to `bizflow_erp` and isolated `bizflow_erp_test`
**No Phase 9 implementation started**

## 1. Executive Summary

All four Phase 8 remediation items were implemented:

1. Supplier payments now require an `Idempotency-Key` and persist replay state.
2. Payment and expense number generation is serialized through company-row locking.
3. Goods receiving locks every target product in ascending product-ID order.
4. The purchase detail UI retains one key per logical receive/payment payload and creates a new key after payload changes, success, or `409`.

The implementation remains native PostgreSQL, Express, and React/Redux. No ORM was introduced.

## 2. Changed Files

### Database

- `database/migrations/003_purchase_payment_events.sql`
- `database/schema.sql`

### Backend

- `server/src/db/migrate.js`
- `server/src/repositories/purchase.repository.js`
- `server/src/services/purchase.service.js`
- `server/src/controllers/purchase.controller.js`
- `server/src/routes/purchase.routes.js`
- `server/src/validators/purchase.validator.js`
- `server/tests/testDatabaseGuard.mjs`
- `server/tests/purchases.test.js`
- `server/package.json`

### Frontend

- `client/src/features/purchases/pages/PurchaseDetailsPage.jsx`
- `client/src/features/purchases/services/purchasesApi.js`
- `client/src/features/purchases/store/purchasesSlice.js`
- `client/src/features/purchases/utils/idempotency.js`
- `client/tests/purchaseIdempotency.test.mjs`
- `client/package.json`

## 3. Migration 003

Migration `003_purchase_payment_events.sql`:

- Adds `uq_expenses_id_company`.
- Adds `purchase_payment_events`.
- Adds company-scoped idempotency-key uniqueness.
- Stores canonical request hash, HTTP status, and original JSON response.
- Adds composite tenant FKs to purchases, payments, expenses, and company memberships.
- Adds company/purchase event lookup indexing.
- Adds key and SHA-256 request-hash constraints.

Database impact:

- No existing rows were backfilled.
- Existing purchase, payment, and expense rows remain unchanged.
- The migration adds new replay metadata and a composite expense identity constraint only.

Migration status:

- `bizflow_erp`: 001 APPLIED, 002 APPLIED, 003 APPLIED.
- `bizflow_erp_test`: 001 APPLIED, 002 APPLIED, 003 APPLIED.

## 4. Supplier-Payment Idempotency

### Implemented

- `POST /api/purchases/:id/payments` requires `Idempotency-Key`.
- Header validation uses a 1-128 character baseline pattern.
- Canonical payload hash includes purchase ID, exact two-decimal amount, payment method, reference number, and notes.
- Exact replay returns the original stored status and JSON response.
- Exact replay makes no payment, expense, purchase, event, or activity-log changes.
- Mismatched key/payload combinations return `409`.
- Concurrent key uniqueness is enforced by `(company_id, idempotency_key)`.

### Transaction

The payment transaction now:

1. Locks the company row.
2. Locks the purchase row.
3. Checks the canonical payment event.
4. Validates outstanding balance and cancelled state.
5. Generates payment and expense numbers.
6. Inserts payment and expense.
7. Updates paid amount/payment status.
8. Inserts activity/audit data.
9. Inserts the payment event.
10. Commits or rolls back atomically.

## 5. Payment and Expense Number Concurrency

`generateNumber()` now locks `companies.id FOR UPDATE` before calculating `MAX(...) + 1`.

Supplier payments also lock the company row before purchase lookup and number generation. This removes same-company concurrent number races for the baseline while preserving existing `PAY-YYYY-NNNN` and `EXP-YYYY-NNNN` formats.

Existing unique indexes remain database-level final guards.

## 6. Goods-Receive Lock Ordering

The receive transaction now:

- Locks the tenant purchase.
- Locks tenant purchase items.
- Collects unique target product IDs.
- Sorts product IDs ascending.
- Locks each target product by ID and company in sorted order.
- Uses the locked products for full and partial stock updates.

This removes receive-only product lock order inversion. Replay lookup remains inside the transaction before stock mutation.

## 7. Frontend Retry-Key Lifecycle

A shared idempotency utility now:

- Generates a key once for one payload.
- Reuses the key while the payload signature remains identical.
- Creates a new key when payload changes.
- Clears the key after success or `409`.
- Supports retain-on-network-failure behavior.

The purchase detail page retains separate key states for goods receive and supplier payment.

Receive modal close/cancel clears the receive key. Payment form success clears the payment key.

## 8. Test Database Safety

A dedicated `bizflow_erp_test` PostgreSQL database was created and seeded for test execution.

The test runner now:

- Requires `NODE_ENV=test`.
- Requires `TEST_DATABASE_URL`.
- Rejects missing test URLs.
- Rejects databases without a `_test` name.
- Rejects `bizflow_erp`.
- Reads `current_database()` and verifies it matches the configured test database.
- Sets `DATABASE_URL` from `TEST_DATABASE_URL` before test modules load.

No development database records were deleted or truncated for test cleanup.

## 9. Test Results

### Backend

Complete backend suite:

- 45 tests
- 45 passing
- 0 failing
- 6 suites

Phase 8-specific coverage includes:

- Missing and malformed receive/payment keys
- Sequential payment exact replay
- Payment key mismatch `409`
- Payment/expense row uniqueness
- Concurrent identical receipt replay
- Full receive reconciliation
- Concurrent supplier payments
- Payment and expense number uniqueness
- Concurrent receive and full stock/ledger reconciliation
- Existing tenant and RBAC coverage

### Frontend

Frontend idempotency unit tests:

- 3 tests
- 3 passing

Coverage includes identical retry key reuse, changed-payload key regeneration, and key clearing.

### Frontend build

Vite production build passed:

- 612 modules transformed
- Production bundle generated successfully

### Migration validation

Offline migration validation passed:

- 3 migration files detected
- 21/21 initial required tables verified

### Migration status

Both `bizflow_erp_test` and `bizflow_erp` report migrations 001, 002, and 003 applied.

## 10. Security and Tenant Isolation

Verified:

- Receive and payment endpoints retain authentication, active membership, company context, company override rejection, and RBAC checks.
- Payment event uniqueness is company-scoped.
- Payment event purchase/payment/expense links are tenant composite FKs.
- Payment and receive payloads cannot supply company or stock state.
- Unit costs remain derived from products.
- PO initial payment remains prohibited.
- Cross-company payment/receive resources remain `404` or tenant-guarded.

## 11. Remaining Risks

| Risk | Status |
|---|---|
| Concurrent receive and adjustment lock order across every stock module | Product ID ordering is receive-side deterministic; all stock-mutating modules should retain the same ascending product-ID convention |
| Payment number replay on exact retry | Resolved in the implemented event path |
| Payment concurrent number generation | Resolved through company locking and existing unique indexes |
| Payment due-date/overdue state | Still unsupported without a verified due-date source |
| Purchase payout accounting classification | Still requires accounting sign-off; baseline expense mapping is not double-entry asset/AP accounting |
| Full receive UI timeout retry | Retained key behavior is implemented; server exact replay is covered |
| Payment key UI cancellation behavior | New key state is cleared on success/409; timeout retries retain key and payload |
| Migration rollback 003 | Migration runner rollback behavior remains transactional; no destructive rollback script was run |

## 12. Acceptance

Phase 8 remediation acceptance is complete for implementation and automated verification:

- Migration 003 is applied to development and test databases.
- Payment replay is database-backed.
- Concurrent payments use company locking and unique event constraints.
- Receiving uses ascending product-ID locks.
- Frontend receipt/payment retry state preserves logical keys.
- Complete backend and frontend checks pass.

No Phase 9 implementation was started.

