# BizFlow ERP - Phase 10 Decision and Migration Review

**Status:** Planning and architecture review only  
**Inputs:** `docs/PHASE_10_FINAL_IMPLEMENTATION_PLAN.md`, PRD, roadmap, schema/migrations, and current Sales/Purchase payment flow evidence  
**Recommendation:** Approve an operational Finance scope and one additive idempotency migration before implementation  
**No implementation tests were run. No source, schema, migration, seed, database, dependency, or deployment changes were made.**

## 1. Decision Summary

| Decision | Recommended resolution | Approval state |
|---|---|---|
| Formal Profit & Loss | Explicitly defer formal P&L from Phase 10; deliver operational income/expense registers and recorded movement only. | Product approval required |
| Sales and manual-entry retries | Add durable replay records for Sales order creation, follow-up Sales payments, and new manual Finance income/expense creates. | Migration and API-contract approval required |
| Purchase payment ownership | Keep payment creation exclusively in Purchases; retain the current `purchase_payment_events` replay mechanism from migration 003. | Adopt as a Phase 10 invariant |
| Finance ownership | Finance may create only standalone manual entries; it may not create or alter source-linked Sales/Purchase payments or mirrored entries. | Adopt as a Phase 10 invariant |
| Roadmap order | Phase 10 Finance -> Phase 11 Reports -> Phase 12 User Management/Roles -> Phase 13 Settings. | Product/roadmap approval required |

These are recommendations, not authorization to start. A pre-migration read-only data check for duplicate or cross-company payment links is also required; its result is not known because no database was queried.

## 2. Formal P&L: Explicitly Deferred

**Formal Profit & Loss, net-profit margin, balance sheet, cash position, and double-entry general ledger are explicitly deferred from Phase 10.** This limits claims to the data represented in current operational records. The PRD requests a profit-and-loss summary and monthly financial reports; this plan treats the formal P&L part as a documented requirement gap rather than presenting an unsupported calculation as accounting fact.

### Reports Phase 10 can support

| Operational report | Source and calculation |
|---|---|
| Income register | `income`, grouped/filtered by `income_date`, category, status, and payment method; distinguish `received`, `pending`, and `cancelled`. |
| Expense register | `expenses`, grouped/filtered by `expense_date`, category, status, and payment method; distinguish `paid`, `pending`, and `cancelled`. |
| Monthly recorded income/expense activity | Sum received income and paid expense rows by their entry dates, show the two totals separately, and optionally show their arithmetic difference as **recorded net movement**, not profit. |
| Category totals | Sum the corresponding income or expense rows by their company-scoped text category and date/status filters. |
| Payment register (read-only/source context) | `payments`, by payment type, date, method, status, and source. Keep separate from mirrored income/expense totals. |
| Current sales/purchase balances | Current `sales.grand_total - paid_amount` and `purchases.grand_total - paid_amount` for eligible, non-deleted/non-cancelled source records. Label them as current order balances, not accounting receivables/payables or historical balances. |

Later Reports work may also use existing tables for sales/order activity, product performance, purchase/receiving activity, inventory movement, and customer history. Any CSV exports belong under the later Reports surface and its existing `reports:export` permission, not a fictional Finance ledger export.

### What the current schema cannot reliably calculate

- **Formal profit or margin:** supplier purchase payouts are currently mirrored into `expenses` as `Inventory Purchase`, but schema and policy do not establish whether those amounts are inventory capitalization, accounts-payable settlement, or P&L expenses.
- **Net sales after refunds:** `sale_refund` is a positive `payments` row. There is no corresponding negative income/reversal entry or journal treatment.
- **Cash or bank balance:** there are no account, opening-balance, transfer, or account-level balance tables. `payment_method` is only a method label.
- **Accrual accounting or AP/AR aging:** purchase due dates/payment terms are not a verified supplier payment-due-date source, and current order balances are mutable rather than historical snapshots.
- **Historical as-of balances:** old balances cannot be reconstructed from current `paid_amount` snapshots without complete, classified, immutable event history and an accounting policy.
- **Tax liability, inventory capitalization, audited statements, payroll, or balanced debit/credit entries.**

The supported metric names are therefore “received income,” “paid expenses,” “pending income/expenses,” “current open sales/purchase balance,” and “recorded net movement.” Never label recorded net movement “profit.”

## 3. Durable Idempotency Design

### Current Sales retry behavior and root cause

The relevant current flow is:

- `server/src/routes/sale.routes.js` registers `POST /:id/payments` behind `sales:update` and request-body validation. The route has no idempotency-header validation.
- `server/src/controllers/sale.controller.js` passes the body to `recordSalePayment`; it does not pass an `Idempotency-Key`.
- `server/src/services/sale.service.js`, `recordSalePayment`, begins a transaction, locks the sale row, checks cancellation and current outstanding balance, allocates payment/income numbers, inserts a payment and matching income row, updates the sale's paid amount/status, and writes an activity log.
- `server/src/repositories/sale.repository.js`, `insertPayment` and `insertSaleIncome`, persist the two linked rows in the same transaction.

The transaction prevents a partial payment/income pair and the sale row lock serializes payments to that sale. It does **not** identify a retry. If the first transaction commits but its HTTP response is lost, the client can send the same amount again. When the sale still has enough outstanding balance, the second request is accepted as another payment, creates a second `payments` row and second `income` row, increments `paid_amount` again, and writes another audit event. If the amount now exceeds the remaining balance, it fails with `409`, but that is not reliable replay protection.

`POST /api/sales` also creates a payment and income row when its initial `paidAmount` is non-zero. Retrying that endpoint can create another sale and repeat the initial payment/income and stock effects. To cover all Sales payment creation paths, idempotency must protect the whole sale-create transaction as well as follow-up payment recording.

By comparison, Purchases already requires `Idempotency-Key` on `POST /api/purchases/:id/payments`. `server/src/services/purchase.service.js` records the payment, linked expense, order balance, audit event, and original response in one transaction. Migration `003_purchase_payment_events.sql` stores the durable event. Keep that existing behavior; do not create a second Finance-side supplier payment flow.

### Key scope and canonical fingerprint

For new Sales and Finance writes, scope the key by:

`(company_id, actor_user_id, idempotency_key)`

Allowed operation types:

- `sale_create`
- `sale_payment`
- `manual_income_create`
- `manual_expense_create`

The operation type and validated resource/path identifier are part of the fingerprint. Reuse of the same key by the same actor in the same company for a different operation, sale ID, or payload returns `409`. A different tenant or actor has an independent scope. The existing Purchases event table retains its current `(company_id, idempotency_key)` uniqueness contract.

Compute SHA-256 over a versioned, server-canonical JSON object after validation and normalization, never over raw JSON bytes or client-supplied hashes:

- `sale_create`: operation/version, normalized customer/date/discount/tax/payment fields, notes, and line items sorted by stable product ID with normalized quantities and monetary values.
- `sale_payment`: operation/version, `saleId`, amount normalized to an exact two-decimal string, payment method, trimmed/null reference number, and trimmed/null notes.
- `manual_income_create`: operation/version and all persisted income fields, including normalized category/title/source, amount, date/status defaults, method, reference, and notes.
- `manual_expense_create`: operation/version and all persisted expense fields, including normalized category/title/vendor, amount, date/status defaults, method, reference, and notes.

Use stable canonicalization rules: fixed property order, explicit null/default representation, ISO dates, sorted item arrays, and decimal strings (not binary floating-point serialization). Do not include IP address, user-agent, or the idempotency key in the hash. For omitted dates/statuses, hash a stable “omitted/default” representation and apply time-dependent defaults only on the first execution; a replay must return the original result, not recompute defaults.

### Event persistence, replay, and conflict behavior

1. Require a syntactically valid opaque `Idempotency-Key` for each operation after the compatibility cutover. Reject missing/blank/invalid keys with `400`.
2. Authenticate and authorize the request, derive company and actor from the verified context, validate the route/body, and compute the canonical hash.
3. Begin `withTransaction`. Lock the company row first, following the shared number-allocation order. Look up an event in the scoped key domain.
4. If an event exists with the same operation and hash, return its stored HTTP status and JSON response body exactly. Do not allocate a new number, mutate business rows, or write a second audit entry.
5. If the same scoped key exists with a different operation/resource/payload hash, return `409` without writes.
6. If no event exists, lock and validate the target records, perform the complete business transaction, write audit rows, then insert the event containing resource IDs, request hash, response status/body. Commit business rows and event atomically; send the HTTP response only after commit.
7. If a uniqueness race occurs, roll back and re-read the committed event. Return the original response only when the stored hash matches; otherwise return `409`. Surface other database errors normally.

The company lock serializes current number allocation and same-company event processing; event uniqueness remains the final concurrency guard. Sale creation/payment, Finance entry writes, and existing Purchase payment flows must use a consistent lock order. If a mutation or audit write fails, the transaction must roll back the payment/entry, number-associated rows, event, and audit together.

For the client, generate one UUID per logical submission and retain both key and immutable request payload across timeouts/retries. Do not rotate the key after a network error or ambiguous response. Clear pending state only after a definitive success or explicit user abandonment; clear it on logout/company switch. New Finance endpoints require keys from their first release.

### Minimum migration recommendation

Recommend one additive, forward-only migration: **`database/migrations/004_financial_write_events.sql`**. Do not create it during this review.

The migration should:

1. Add `UNIQUE (id, company_id)` to `income` so event rows can use a tenant-composite FK. `sales`, `payments`, and `expenses` already expose the corresponding composite identity.
2. Add partial unique indexes on `(company_id, payment_id)` for `income` and `expenses` where `payment_id IS NOT NULL`. This enforces at most one mirrored income/expense entry per source payment.
3. Create `financial_write_events` with:
   - identity primary key, `company_id`, `actor_user_id`, operation type, idempotency key, SHA-256 request hash, response status/body, nullable `sale_id`, `payment_id`, `income_id`, `expense_id`, and creation time;
   - unique `(company_id, actor_user_id, idempotency_key)`;
   - composite tenant FKs to the actor membership and referenced `sales`, `payments`, `income`, and `expenses` rows;
   - checks for supported operation types, valid key/hash/status, and the correct reference-ID shape for each operation.

This is the minimum recommended durable store for the three new operation families plus replay-safe Sale creation. It adds no category/accounting tables and requires no backfill of old requests. The two payment-link unique indexes are important integrity guards, not a substitute for idempotency keys.

Before any approved migration, perform read-only preflight checks for duplicate `(company_id, payment_id)` links and for existing cross-company source links. Do not modify or deduplicate records automatically. If preflight finds conflicts, stop and obtain a separately approved data-reconciliation decision; otherwise the unique-index/FK migration may fail or preserve incorrect historical links.

### Existing records and backward compatibility

- Do not backfill historical Sales/Purchase/Finance rows into the event table: old requests have no trustworthy request key or canonical payload, so replay identity cannot be inferred.
- Existing business rows remain unchanged. The new event ledger protects only requests processed after the new server contract is active.
- Existing Purchase payment requests already send a key and retain their current contract; no Purchase API migration is needed for replay safety.
- Current Sales clients do not send a key. Coordinate a client/server release: add key generation and retention to sale creation/payment clients, apply the additive migration, deploy key-aware server handling, then make the key mandatory. During a compatibility period, missing-key legacy Sales requests may be accepted only if explicitly approved and must be documented as not replay-safe; after the cutoff, reject them with `400` and a reload/update message rather than silently accepting unprotected writes.
- Finance endpoints are new, so require idempotency keys immediately.
- Keep the response body/status in the event until an explicitly designed retention policy exists; deleting event records reopens the replay window.

## 4. Strict Payment Source Ownership

### Write authority

| Operation | Only authoritative writer | Permission |
|---|---|---|
| Initial customer payment submitted with a sale | Sales create flow (`POST /api/sales`) | `sales:create` |
| Follow-up customer receipt | Sales payment endpoint (`POST /api/sales/:id/payments`) | `sales:update` |
| Supplier payout | Purchase payment endpoint (`POST /api/purchases/:id/payments`) | `purchases:update` |
| Standalone non-sale income | Finance manual income endpoint | `finance:create` |
| Standalone non-purchase expense | Finance manual expense endpoint | `finance:create` |

Finance must never insert a `payments` row, create a sale/purchase-linked income/expense row, or initiate a customer receipt/supplier payout. The source module owns payment type, source ID, amount validation, paid-balance update, source status, idempotency, and audit.

### Read and report behavior

- Sales receipts appear from their existing `income` row; do not also add the linked `payments` row to the Finance transaction union or income totals.
- Purchase payouts appear from their existing linked `expenses` row; do not also add the linked `payments` row to expense totals.
- Join payment and source-order metadata using both source ID and the authenticated `company_id`; do not use client-supplied links.
- Mark linked records `sourceManaged`; reject Finance update/archive attempts with `409`. Manual Finance payloads reject `saleId`, `purchaseId`, `paymentId`, `supplierId`, source type, and caller-supplied number/recorder fields.
- Reserve the source categories `Sales Revenue` and `Inventory Purchase` for source-generated entries. Manual entries are explicitly for other receipts/outflows; arbitrary text entry cannot technically detect a real-world duplicate without a source key.
- `finance:read` governs Finance registers. Do not leak customer, supplier, invoice, or PO fields to a user lacking the corresponding `sales:read` or `purchases:read`; return only permitted financial/source-type context unless source-read permission is also present.
- Payment creation remains controlled by Sales/Purchases permissions, not `finance:create`. Finance `update/delete` applies only to unlinked manual rows.

## 5. Roadmap Sequencing Decision

### Evidence and comparison

- PRD places Finance Management before Reports & Analytics; Settings includes user management and roles/permissions.
- `PAGE_MAPPING.md` orders the screen groups `l` Finance, `m` Reports, `n` User Management/Roles, and `o` Settings.
- `NEXT_PHASE_IMPLEMENTATION_PLAN.md` recommended HR before Finance/Reports; Phase 9 is now approved complete.
- `IMPLEMENTATION_PLAN.md` has an older Phase 2 commitment for User Management and Settings, but groups HR, Finance, Dashboard, and Reports together in Phase 5.
- Authentication, company membership/context, permission loading, company currency/tax fields, and Finance permission catalog already exist. User/role administration and Settings screens/routes are placeholders, but they are not prerequisites for Finance or the reports APIs.

### Proposed sequence and exact roadmap change

Adopt this order after Phase 9:

1. **Phase 10 - Finance:** operational registers, summaries, payment-linked history, and approved idempotency work.
2. **Phase 11 - Reports:** build after Finance APIs exist; use `reports:read` and `reports:export`.
3. **Phase 12 - User Management and Roles:** complete `n1`/`n2` user, role, and permission administration.
4. **Phase 13 - Settings:** complete `o1`/`o2` company/profile/billing settings.

Treat authentication/RBAC foundations from old Phase 2 as completed, and move only the unfinished User Management/Settings UI/API items from that phase into the later sequence above. Split the old combined Phase 5 module list into the ordered Finance and Reports phases; do not reopen completed HR or dashboard work. Keep the existing route/permission architecture. These are proposed roadmap edits only; no roadmap file is modified in this review.

Dependencies are one-way: Reports depends on Finance's stable date/category/status semantics; Finance depends on existing auth/RBAC and company settings fields, not on the user-management/settings screens. User Management and Settings can follow Reports; their later position is roadmap sequencing, not a technical prerequisite.

## 6. Approval Checklist

### Decisions requiring owner approval

- [ ] Confirm formal P&L, profit margin, cash/bank balances, accrual accounting, and aging are deferred from Phase 10.
- [ ] Approve the source-module-only rule and the “recorded net movement” terminology.
- [ ] Approve the Phase 10 -> 11 -> 12 -> 13 sequence and the proposed reclassification of the old Phase 2/5 backlog.
- [ ] Approve migration `004_financial_write_events.sql` scope: one event table, income composite identity, and unique per-payment income/expense link indexes.
- [ ] Approve making `Idempotency-Key` mandatory for `POST /api/sales`, `POST /api/sales/:id/payments`, and new Finance create endpoints after a coordinated compatibility window.
- [ ] Confirm legacy Sales clients may have a short explicitly non-replay-safe transition, or require a coordinated cutover that rejects stale clients immediately.
- [ ] Confirm historical duplicate/cross-company-link preflight conflicts must block migration pending separately approved reconciliation.

### Technical recommendations (not tests or implementation)

- Use the `withTransaction` pattern, same-company row locks, deterministic payload hashes, exact stored-response replay, and unique event keys.
- Keep purchase-payment migration 003 and behavior unchanged.
- Require the same idempotency key and canonical payload for each retry; never infer or synthesize a retry key from amount/date alone.
- Add integration coverage for same-key exact replay, same-key/different-payload `409`, different-resource key reuse conflict, simultaneous duplicate requests, audit/insert rollback, number allocation, tenant/actor scope, and stale-client missing-key behavior.
- Add source-ownership tests proving Finance cannot post linked payments and a single source payment appears once in Finance totals/history.
- Test that audit failure rolls back the source payment, mirrored row, paid-balance update, and idempotency event.
- Preserve request/response replay rows for as long as retry replay is promised.

### Proposed affected files/modules if approved

- New migration: `database/migrations/004_financial_write_events.sql`; migration validator expectations only if the existing validator requires a table check.
- Sales backend: `server/src/routes/sale.routes.js`, `server/src/controllers/sale.controller.js`, `server/src/validators/sale.validator.js`, `server/src/services/sale.service.js`, `server/src/repositories/sale.repository.js`.
- Sales frontend: the sale API client, create-sale/payment UI, and client state that must retain a key/payload until a definitive outcome.
- Finance backend: new Finance route/controller/validator/service/repository files and registration in `server/src/routes/index.js`.
- Finance frontend: feature API/state/pages, `/finance/*` route replacement, and pending-request key retention.
- Tests: Sales integration tests, new Finance integration tests, migration/schema validation tests, and existing tenant/RBAC regression suites.
- Purchases: retain current source ownership and replay behavior; add regression assertions only if Finance projections touch it.

### Risks and rollback considerations

- Migration preflight can discover historical duplicate payment links or cross-company references. Do not clean them up in this migration; stop for a separately approved reconciliation.
- The additive event table and indexes do not rewrite business rows, but index/constraint creation takes locks and can fail if preflight data violates uniqueness.
- Deploying a server that requires keys before clients retain them breaks existing Sales payment/create requests. The rollout must have a compatibility plan and a definitive cutoff; do not silently accept missing keys while claiming replay safety.
- Event-table removal would erase replay identity. Roll back application code without dropping the table or unique constraints; use a later compensating migration only after the replay guarantee is intentionally withdrawn and separately approved.
- Downgrading to old Sales code restores the duplicate-on-retry risk. Mark the endpoint non-replay-safe until the key-aware code is restored.
- No migration, rollback, data query, test, or deployment was performed for this review.

## 7. Remaining Blockers and Readiness

The architecture recommendations now define a consistent operational Finance boundary, source ownership, idempotency contract, migration shape, backward-compatibility approach, and phase sequence. There is no unresolved design choice that can be safely defaulted without owner approval.

**Safe implementation is blocked until:** (1) the owner approves the P&L deferral and roadmap order, (2) migration/idempotency and legacy-client policy are approved, and (3) a read-only preflight confirms existing source-payment links satisfy the proposed uniqueness/tenant assumptions. If the preflight finds violations, stop and obtain a separate data-reconciliation decision before any migration.

No tests were run and no test result is claimed. No code, migration, database, seed, dependency, deployment, Phase 10 implementation, or Phase 11 implementation was started.
