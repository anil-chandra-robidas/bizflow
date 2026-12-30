# BizFlow ERP - Phase 10 Financial Data Preflight Report

**Status:** Read-only preflight complete

**Scope:** Existing BizFlow data, financial schema, Phase 10 planning documents, migration runner, source-module payment ownership, and legacy API behavior.

**Result:** No existing duplicate or cross-company financial-reference conflict was found by the tested preflight checks. Phase 10 implementation remains blocked pending explicit owner approval and because the proposed `004_financial_write_events.sql` migration does not yet exist.

**Safety:** No source code, dependency, configuration, seed, migration, or database record was modified. The database was inspected with `SELECT`-only queries and migration status checks.

## 1. Executive Summary

| Area | Result | Severity |
|---|---|---|
| Duplicate payment records | 0 duplicate payment numbers or exact active payload candidates found | Clear for tested live data |
| Duplicate income records | 0 duplicate candidates found | Clear for tested live data |
| Duplicate expense records | 0 duplicate candidates found | Clear for tested live data |
| Cross-company financial references | 0 tested mismatches found | Clear for tested live data |
| Sales payment ownership | 0 mismatches found | Clear for tested live data |
| Purchase payment ownership | 0 mismatches found; purchase replay protection exists | Clear for tested live data |
| Proposed migration `004` | File is absent | Blocker |
| Sales replay compatibility | Sale create/payment paths do not require or retain an idempotency key | Legacy compatibility blocker |
| Purchase replay compatibility | Purchase receive/payment paths already require replay keys | Preserve unchanged |
| Migration safety | Applied migrations are tracked and transactional; 004-specific validation/preflight is absent | Approval and data gate required |

## 2. Live Data Preflight

Migration status was checked with the existing read-only `db:migrate:status` runner:

- `001_initial_schema.sql`: applied
- `002_purchase_receipt_events.sql`: applied
- `003_purchase_payment_events.sql`: applied

Live row counts:

| Table | Count |
|---|---:|
| payments | 3 |
| income | 2 |
| expenses | 3 |
| sales | 2 |
| purchases | 2 |
| purchase_payment_events | 0 |

The `sale_payment_events` table does not exist.

### 2.1 Duplicate payment records

The live database had:

- 0 repeated `(company_id, payment_number)` values.
- 0 repeated completed/active payload candidates sharing company, target type, sale/purchase ID, amount, method, date, and reference number.

The existing unique constraint `(company_id, payment_number)` already protects payment numbers per company. No database-level payment-link deduplication exists beyond application logic and transaction locking.

### 2.2 Duplicate income and expense records

The live database had:

- 0 duplicate income candidates sharing company, payment ID, sale ID, number, amount, and date.
- 0 duplicate expense candidates sharing company, payment ID, supplier ID, number, amount, and date.

These checks prove only the tested exact criteria. They do not prove that two manually entered but differently identified records describe the same real-world transaction.

### 2.3 Cross-company references

No mismatch was found for:

- Payment to sale
- Payment to purchase
- Income to sale
- Income to payment
- Expense to supplier
- Expense to payment
- Sale payment ownership
- Purchase payment ownership

The current database schema has `payments.sale_id`, `payments.purchase_id`, `income.sale_id`, `income.payment_id`, `expenses.supplier_id`, and `expenses.payment_id` as ordinary foreign keys, not composite `(id, company_id)` foreign keys. Application queries and source transactions currently use tenant IDs, but direct SQL or a future caller could still insert mismatched cross-company links unless composite constraints are added.

## 3. Sales and Purchase Payment Ownership

### Sales

The Sales follow-up payment service creates, in one transaction:

1. a `payments` row owned by `(company_id, sale_id)`;
2. a mirrored `income` row owned by `(company_id, sale_id, payment_id)`;
3. the sale paid-balance/status update;
4. an activity-log entry.

The live data had no owner mismatch between sales payments and their sales. The code does not currently provide durable replay protection for `POST /api/sales/:id/payments`.

### Purchases

The Purchase payment service creates, in one transaction:

1. a `payments` row owned by `(company_id, purchase_id)`;
2. a mirrored `expenses` row;
3. the purchase paid-balance/status update;
4. an activity-log entry;
5. a `purchase_payment_events` replay record.

Live data had no owner mismatch. Migration 003 and the purchase replay-key contract are already applied and working in source code.

### Finance boundary

The reviewed Phase 10 plans require Finance to be read/reporting-only for source-linked rows and to own only standalone manual income/expense records. Finance must not create `payments`, sale-linked income, or purchase-linked expenses.

## 4. Proposed `004_financial_write_events.sql`

No `database/migrations/004_financial_write_events.sql` file exists. The proposal is documented only in the Phase 10 review and implementation plan.

The planning review proposes:

- an additive event table for replay-safe financial writes;
- company-scoped idempotency uniqueness;
- canonical request hashes;
- exact stored response replay;
- composite payment/source identity protection;
- unique per-payment income/expense links;
- no historical row backfill;
- no existing-row rewrites;
- application changes to use the event contract;
- migration-runner validation for the new table.

The proposed migration must not be assumed to exist or be safe merely because the planning documents describe it. It has not been inspected as SQL or assessed for lock duration, constraint repair needs, or offline validation behavior.

## 5. Legacy API Compatibility

### Purchase APIs

Purchase receive and supplier-payment endpoints already require `Idempotency-Key`, enforce the 1–128 character key format, calculate a canonical request hash, store exact responses, and replay exact matching requests. Existing clients that call these endpoints must continue supplying a valid key.

No compatibility change is recommended for the existing Purchase contract.

### Sales APIs

The live source has no `Idempotency-Key` requirement or replay event for:

- `POST /api/sales`
- `POST /api/sales/:id/payments`

Existing Sale clients and API calls therefore remain compatible at the cost of no durable replay protection. A key requirement must be coordinated with frontend key generation and pending-request retention.

The reviewed compatibility recommendation is:

1. Add client key generation before or during a server upgrade.
2. Add a compatible server acceptance window for legacy missing keys if explicitly approved.
3. Mark that window clearly as non-replay-safe.
4. Define and announce a cutoff.
5. Reject missing keys after the cutoff.

Making the key mandatory immediately would break stale legacy Sales clients.

### Finance APIs

Finance endpoints do not exist yet. If implemented, standalone create endpoints should require idempotency immediately because no historical request semantics are available to infer replay identity.

## 6. Migration Safety

### Existing runner safety

The migration runner provides:

- an advisory lock;
- SHA-256 checksum tracking;
- per-migration transactions;
- rollback on migration failure;
- production guard;
- applied/pending status reporting;
- forward-migration enforcement by checksum.

Offline validation rejects non-SQL transaction control and enforces the required migration filename pattern.

### 004-specific safety gaps

Before approval or implementation, the migration needs:

1. a read-only preflight report with SQL-level duplicate/cross-company checks;
2. explicit reconciliation if preflight finds conflicts;
3. unique constraints that fit existing data;
4. composite tenant foreign keys or equivalent constraints for all source links;
5. migration-runner validation for the 004 table and constraints;
6. a data-size and lock assessment for index/constraint creation;
7. a backup requirement in staging/production rollout;
8. a forward-fix rollback policy: do not drop the event table or uniqueness guarantees in normal application rollback;
9. a compatibility cutover for legacy Sales clients;
10. integration tests for exact replay, payload mismatch, concurrent replay, tenant isolation, and audit/transaction rollback.

The migration itself should remain additive and should not rewrite or clean historical financial rows. Index or constraint creation should be separately authorized if it may lock live tables.

## 7. Schema and Referential Integrity Risks

The current financial schema is sufficient for operational Phase 10 planning but is not fully tenant-safe at the database constraint level:

- `payments.sale_id` and `payments.purchase_id` are global-ID foreign keys; the XOR check does not encode company identity.
- `income.sale_id` and `income.payment_id` are global-ID foreign keys.
- `expenses.supplier_id` and `expenses.payment_id` are global-ID foreign keys.
- `003` event tables use composite `(id, company_id)` and `(purchase_id, company_id)` constraints.
- Existing live tests did not find violations, but they remain possible through direct SQL or future writes.

The 004 migration should consider adding:

- company-composite foreign keys for payment/source links;
- unique indexes preventing duplicate source-generated income/expense rows per payment;
- sale and purchase event uniqueness scoped by `(company_id, idempotency_key)`;
- tenant/actor membership checks for event records;
- migration-time preflight validation that fails rather than silently backfills or rewrites.

## 8. Final Preflight Gate

**PASS for existing live data:** no duplicate or cross-company conflict was found in the tested financial data.

**NOT READY for migration or implementation:** approval is required for:

- the proposed operational Finance scope;
- formal P&L and accounting-model deferral;
- source-module-only financial ownership;
- migration `004` design and scope;
- mandatory Sales and Finance idempotency behavior;
- the legacy Sales client compatibility window;
- migration-time composite-constraint additions;
- staging/production backup and lock-handling plans.

No migration was proposed as an executable artifact, no migration was applied, and no database data was changed.
