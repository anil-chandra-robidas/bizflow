# BizFlow ERP - Phase 10 Owner Decisions

**Status:** Pending owner approval
**Purpose:** Finalize the Phase 10 product and migration decisions without authorizing implementation.
**Safety:** This document contains proposals only. No application source code, migration, database record, dependency, seed, or deployment was modified.
**Approval status:** Every decision in this document, including the matrix below, is **PENDING OWNER APPROVAL**. Nothing here records or implies approval.

## 1. Accounting Boundary

**PENDING OWNER APPROVAL**

Phase 10 Finance shall be an operational income, expense, and transaction-history module built on the existing `income`, `expenses`, `payments`, sales, purchases, and audit records.

Proposed boundary (pending approval):

- Finance shall show received income, paid expenses, category totals, monthly recorded activity, and current open sales/purchase balance snapshots.
- “Recorded net movement” may be used only as received income minus paid expenses.
- The system shall not present recorded net movement as profit or net-profit margin.
- Formal Profit and Loss, debit/credit journals, chart of accounts, account balances, opening balances, cash or bank balances, reconciliation, inventory capitalization accounting, tax liability, balance-sheet reporting, accounts-receivable aging, accounts-payable aging, and audited financial statements are deferred.
- `payment_method` shall remain a descriptive method label, not a bank or cash account.
- Entry dates shall be used for operational registers and monthly activity. Current order balances shall not be rewritten as historical balances for a selected date range.
- Formal P&L or profit-margin requirements shall trigger a separate accounting design and schema review before implementation.

The purchase-payout expense mapping in existing data shall remain an operational compatibility category only. The system shall not assert that `Inventory Purchase` has an established accounting classification until owner/accounting approval is recorded.

## 2. Sales and Purchase Source Ownership

**PENDING OWNER APPROVAL**

### Sales

- Sales shall be the sole writer of initial sale receipts and follow-up customer payments.
- A Sale create with a positive initial payment shall create the sale, payment, and mirrored income records atomically.
- A follow-up Sales payment shall create the payment and mirrored income record, update the sale paid balance/status, and write audit activity in one transaction.
- Finance shall not create or alter sale-linked payments or income.
- Sales receipts shall appear once through their existing `income` row. The matching `payments` row shall not be added again to transaction totals or income totals.

### Purchases

- Purchases shall be the sole writer of supplier payouts.
- Purchase payment writes shall create the payment and mirrored expense row, update the purchase paid balance/status, write audit activity, and retain the existing replay event atomically.
- Migration `003_purchase_payment_events.sql` and the Purchase receive/payment replay contracts shall remain unchanged.
- Finance shall not create or alter purchase-linked payments or expense rows.
- Purchase payouts shall appear once through their existing `expenses` row. The matching `payments` row shall not be added again to transaction totals or expense totals.

## 3. Legacy Sales API Idempotency Compatibility Policy

**PENDING OWNER APPROVAL**

The proposed policy is:

1. **Option A (proposed):** coordinate rollout of key-retaining Sales clients and key-aware server handling, followed by a **30-day compatibility window**.
2. The 30-day window begins when the coordinated release makes key-aware client and server handling available. The calendar cutoff date shall be recorded from that release date before enforcement.
3. Legacy clients shall be identified by requests that omit `Idempotency-Key`.
4. During the 30-day window, missing-key Sales requests may be accepted only as a temporary compatibility measure and remain explicitly non-replay-safe.
5. New clients shall send one valid opaque key per logical submission and retain the key and immutable payload across timeouts and ambiguous responses.
6. Clients shall not rotate the key after a network error or ambiguous response. Pending state shall be cleared only after definitive success or explicit abandonment.
7. After the compatibility cutoff, `Idempotency-Key` is mandatory for `POST /api/sales` and `POST /api/sales/:id/payments`. Requests without the key shall be rejected with `400` and an actionable reload/update message.
8. Invalid keys shall also be rejected. The server shall not silently accept stale-client traffic or claim replay safety for requests without a key.
9. A definitive calendar cutoff and release shall be announced before enforcement.
10. The compatibility window shall not permit requests with a key to bypass canonical payload matching or replay storage.

### Owner choices requiring confirmation

- **Proposed choice:** Option A, coordinated key-aware client/server rollout followed by a 30-day compatibility window.
- **Not specified yet:** calendar start/cutoff dates, pending the coordinated release date.
- **Status:** **PENDING OWNER APPROVAL**.

All Sales client, server, release, and support timelines remain pending owner approval.

## 4. Mandatory Idempotency Requirements

**PENDING OWNER APPROVAL**

The following requirements are proposed for implementation after owner approval.

### 4.1 Sales creation

`POST /api/sales` shall require a valid `Idempotency-Key` after the coordinated compatibility cutoff.

The proposed key scope shall be:

`(company_id, actor_user_id, idempotency_key)`

The key shall cover the complete sale-create transaction, including sale, sale items, inventory movement, initial payment, mirrored income, and audit activity.

A matching replay shall return the exact stored HTTP status and JSON response body without creating or updating another row.
A reused key with a different operation, payload, resource, or canonical identity shall return `409`.

### 4.2 Sales payments

`POST /api/sales/:id/payments` shall require a valid `Idempotency-Key` after the coordinated compatibility cutoff.

The key shall cover the sale ID, normalized amount, payment method, reference, notes, operation type, and versioned canonical payload.

A matching replay shall return the original payment result exactly and shall not allocate another number or create another payment/income pair.
A reused key with a mismatched sale or payload shall return `409`.

### 4.3 Manual Finance income

New `POST /api/finance/income` requests shall require a valid `Idempotency-Key` immediately in the first Finance release.

The canonical payload shall include the validated and normalized category, title, source name, amount, income date, payment method, reference number, status/default, and notes.
The replay scope shall be company and actor based, and the response shall be returned exactly only for a matching operation and payload.

### 4.4 Manual Finance expenses

New `POST /api/finance/expenses` requests shall require a valid `Idempotency-Key` immediately in the first Finance release.

The canonical payload shall include the validated and normalized category, title, vendor name, amount, expense date, payment method, reference number, status/default, and notes.
The replay scope shall be company and actor based, and the response shall be returned exactly only for a matching operation and payload.

### Common replay rules

- Keys shall be opaque, syntactically valid, and 1–128 characters using the existing Purchase-compatible character policy.
- Request fingerprints shall use SHA-256 over a versioned, server-canonical JSON representation after validation and normalization.
- Raw request bytes, IP address, user-agent, and the key itself shall not be included in the fingerprint.
- Stored HTTP status and JSON response bodies shall be replayed exactly.
- Missing keys shall use the policy in Section 3 for Sales. Finance create endpoints shall reject missing keys in the initial release.
- Mutations and audit writes shall commit atomically with event creation.
- A uniqueness race shall re-read and replay a matching event or return `409` for a payload mismatch.

## 5. Purchase Payment and Expense Classification Boundary

**PENDING OWNER APPROVAL**

### Purchase payment boundary

- A purchase payment is a source-module transaction that records supplier payout against a purchase.
- The authoritative records remain `payments` plus the linked purchase and operational `expenses` row.
- Purchase payments shall retain their existing `Idempotency-Key` contract and `purchase_payment_events` replay behavior.
- Purchase receive operations and purchase payment operations shall remain separate replay domains and contracts.

### Expense classification boundary

- Existing supplier payouts shall continue to use the compatibility category `Inventory Purchase`.
- This label is for operational traceability and shall not be treated as evidence of inventory capitalization, accounts-payable settlement, or P&L expense recognition.
- Manual expense entries shall not include purchase, supplier, or payment source IDs.
- Manual `Inventory Purchase` category entry is proposed to be reserved or otherwise restricted because it denotes a source-managed purchase flow.
- Changing a supplier payout from an expense record through Finance shall not be allowed. Corrections shall belong to an approved Purchases reversal workflow.
- Formal inventory, capitalization, payable-aging, or accrual treatment shall require a separate accounting design.

## 6. Finance Category Policy

**PENDING OWNER APPROVAL**

- Categories shall remain text fields in `income.category` and `expenses.category`; no category catalog or global category table shall be introduced in Phase 10.
- Input shall be trimmed and normalized consistently by whitespace.
- Category options shall be derived only from active entries belonging to the authenticated company and matching entry type.
- Matching shall be case-insensitive for reuse of existing canonical spelling.
- New manual categories shall be created only by recording a manual entry.
- `Sales Revenue` and `Inventory Purchase` shall remain reserved for source-managed entries.
- Manual entry screens shall not imply category administration or a cross-company category catalog.

## 7. Per-Company Financial Number Allocation

**PENDING OWNER APPROVAL**

- Income numbers shall use `INC-YYYY-NNNN`.
- Expense numbers shall use `EXP-YYYY-NNNN`.
- Payment numbers shall use `PAY-YYYY-NNNN`.
- Allocation shall be scoped to the company and UTC year.
- Every number-producing writer shall lock the company row before calculating and inserting its number.
- Number allocation and the associated business/audit/event writes shall occur in the same transaction.
- Soft-deleted rows shall participate in maximum sequence calculations so references are not reused.
- Existing company-scoped unique indexes shall remain the final duplicate guard.
- All Sales, Purchases, and Finance number writers shall use the same lock order to reduce deadlock risk.

## 8. Roadmap Sequence

**PENDING OWNER APPROVAL**

The proposed implementation sequence is:

1. **Finance**
2. **Reports**
3. **User Management/Roles**
4. **Settings**

This sequence resolves the older combined Phase 2 and Phase 5 roadmap grouping. Authentication/RBAC foundations, existing Finance permissions, and company context are prerequisites already used by Finance and are not reasons to reopen unfinished User Management/Settings screens before Finance.

The sequence is a roadmap decision only. It shall not start implementation until owner approval.

## 9. Migration 004 Requirements

**PENDING OWNER APPROVAL**

Migration `004_financial_write_events.sql` is proposed to be one additive, forward-only migration. It shall not create a category catalog or accounting tables and shall not backfill historical write events.

### Required schema changes

- Add a composite `(id, company_id)` uniqueness constraint to `income`.
- Add partial unique indexes for source-payment links:
  - one active `income` row per non-null `payment_id` per company;
  - one active `expenses` row per non-null `payment_id` per company.
- Create `financial_write_events` with:
  - identity primary key;
  - `company_id`;
  - `actor_user_id`;
  - operation type;
  - idempotency key;
  - SHA-256 request hash;
  - stored HTTP status;
  - stored JSON response body;
  - nullable sale, payment, income, and expense references;
  - creation timestamp.
- Add unique `(company_id, actor_user_id, idempotency_key)`.
- Add composite tenant foreign keys for actor membership and every referenced sale, payment, income, and expense row.
- Add checks for allowed operation types, key format, request hash format, response status, and operation-specific reference shapes.
- Add indexes needed for company-scoped lookup and replay.

The proposed event domains shall cover:

- `sale_create`
- `sale_payment`
- `manual_income_create`
- `manual_expense_create`

### Pre-migration gates

Before migration approval or execution:

- confirm live preflight remains free of duplicate `(company_id, payment_id)` income/expense links;
- confirm live cross-company source links remain absent;
- obtain a separate reconciliation decision if data conflicts are found;
- do not rewrite, deduplicate, or clean historical rows within migration 004;
- measure table/index lock impact;
- confirm staging and production backup procedures;
- confirm 004 table and constraint validation in the migration runner;
- confirm forward-only migration checksums and transaction behavior;
- add integration tests for replay, mismatch, concurrency, tenant isolation, audit rollback, and legacy missing-key behavior.

### Existing migration behavior

- Purchase receipt and payment replay behavior shall remain unchanged.
- Migration 004 shall not alter the existing Purchase event tables or Purchase replay contracts.
- Historical Sales, Purchase, and Finance rows shall remain unchanged and shall not be inferred into event rows.
- Event retention shall continue until an explicitly approved retention policy is adopted.

## 10. Migration 004 Rollback Considerations

**PENDING OWNER APPROVAL**

The proposed rollback policy is:

- Application rollback shall not drop migration 004 tables or uniqueness guarantees during normal rollback.
- If application code is rolled back, Sales and Finance shall be marked non-replay-safe unless key-aware code remains active.
- Migration rollback through a compensating forward migration shall be used only for an approved withdrawal of replay/constraint guarantees.
- Dropping `financial_write_events` would reopen replay protection gaps and shall be a separately approved forward-fix action, not a normal application rollback.
- Dropping the unique per-payment indexes or tenant composite constraints would reintroduce duplicate-link or cross-company integrity risks.
- A migration failure shall roll back the migration transaction and leave the event table and constraints unapplied.
- Production migration shall remain blocked unless a recent backup exists and the migration/lock plan is approved.
- Downgrade to legacy Sales code shall restore the duplicate-on-retry risk until key-aware behavior is restored.
- Retain stored replay responses as long as replay guarantees are promised.

## 11. Explicit Unresolved Owner Decisions

The following items are unresolved and must remain pending until the owner records a decision:

- Approve or reject the operational Finance accounting boundary.
- Approve or reject deferral of formal P&L, profit/margin, cash/bank balances, aging, and double-entry accounting.
- Approve or reject the proposed coordinated Sales legacy-client compatibility window.
- Confirm the compatibility cutoff date and stale-client behavior.
- Approve or reject mandatory key requirements for Sales create and Sales payment.
- Approve or reject immediate mandatory key requirements for manual Finance income and expense create endpoints.
- Approve or reject per-company, per-actor replay scoping.
- Approve or reject the source-module-only payment rule.
- Approve or reject the `Inventory Purchase` operational classification boundary.
- Approve or reject the text-category policy and reserved source categories.
- Approve or reject the Finance → Reports → User Management/Roles → Settings roadmap.
- Approve or reject migration 004 scope.
- Approve or reject migration 004 composite constraints and per-payment unique indexes.
- Approve or reject the live-data reconciliation gate and production backup/lock policy.

**No proposed decision in this document is approved. Implementation remains prohibited until explicit owner approval is recorded outside this planning document.**

## 12. Final Owner Decision Matrix

Every row is **PENDING OWNER APPROVAL**. The alternatives are presented for owner decision; they are not approvals or implementation instructions.

| Decision | Proposed decision | Business impact | Technical impact | Risks | Alternative | Required owner approval |
|---|---|---|---|---|---|---|
| Operational Finance vs. double-entry accounting | Phase 10 provides operational income/expense records and source-linked transaction history, not double-entry accounting. | Delivers usable financial operations without claiming accounting completeness. | Uses the existing `income`, `expenses`, `payments`, and source tables; no chart of accounts or journal model. | Users may mistake operational records for an accounting ledger. | Defer Finance until a separately scoped accounting model is designed. | Approve operational scope or require accounting design before Phase 10. |
| Formal P&L deferral | Defer formal P&L, audited statements, balance sheet, cash/bank balances, accrual accounting, and aging. | Leaves the PRD's formal P&L request unmet in Phase 10 and requires clear disclosure. | No P&L/accounting tables or unsupported calculations are added. | Product expectation mismatch; purchase and refund treatment are unresolved. | Expand scope only after accounting policy, data model, and migration are separately approved. | Explicitly accept the requirement gap or direct a separate accounting scope. |
| Profit and margin reporting | Do not label recorded net movement as profit or show profit margin. Use received income, paid expenses, and optionally their arithmetic difference as “recorded net movement.” | Reduces the chance of misleading financial decisions. | Requires consistent labels and removal/replacement of profit and margin KPIs in applicable surfaces. | Even “net movement” can be misread without explanatory context. | Omit the difference KPI and report income and expenses separately. | Approve terminology and whether to show the arithmetic difference. |
| Sales creation idempotency | Require `Idempotency-Key` for `POST /api/sales` after the coordinated Sales cutoff; persist the event atomically with the whole sale-create transaction. | Prevents a lost response/retry from creating a second sale, stock movement, or initial receipt. | Requires canonical hashing, exact response replay, and event persistence for sale, items, inventory, initial payment/income, and audit. | Incorrect key/payload identity can reject legitimate actions or permit duplicate effects if scope is flawed. | Keep current non-replay-safe behavior and explicitly accept duplicate-on-retry risk. | Approve mandatory key, canonical request semantics, key scope, and cutoff. |
| Sales payment idempotency | Require `Idempotency-Key` for `POST /api/sales/:id/payments` after the coordinated cutoff; replay the stored result for an exact retry. | Prevents repeated receipts and mirrored income after ambiguous responses. | Requires sale-scoped canonical payload identity and atomic event/payment/income/balance/audit writes. | Existing endpoint is currently not replay-safe; transitional requests without keys remain exposed. | Preserve the current behavior and document retry risk. | Approve mandatory key, exact replay/conflict behavior, and cutoff. |
| Manual Finance income idempotency | Require a valid key from the first release of `POST /api/finance/income`; persist exact response with the manual entry and audit write. | Avoids duplicate manual income after timeout/retry. | Requires the Finance event operation, canonical DTO fingerprint, atomic transaction, and client key retention. | Users may create semantic duplicates with different keys; idempotency cannot identify separate requests as the same real-world receipt. | Launch without durable replay protection and explicitly accept duplicate-on-retry risk. | Approve mandatory first-release key and replay policy. |
| Manual Finance expense idempotency | Require a valid key from the first release of `POST /api/finance/expenses`; persist exact response with the manual entry and audit write. | Avoids duplicate manual expense after timeout/retry. | Requires the Finance event operation, canonical DTO fingerprint, atomic transaction, and client key retention. | Different keys can still create duplicate descriptions of the same real-world expense. | Launch without durable replay protection and explicitly accept duplicate-on-retry risk. | Approve mandatory first-release key and replay policy. |
| Legacy Sales API compatibility and cutoff | **Option A proposed:** coordinate key-retaining client rollout and key-aware server handling, then allow a 30-day compatibility window. After cutoff, `Idempotency-Key` is mandatory for Sales creation and payments; requests without it are rejected with `400`. The calendar cutoff depends on the coordinated release date. | Avoids an unannounced break for stale clients while creating a path to replay-safe writes. | Needs client/server release coordination, pending request retention, cutoff communications, and missing-key behavior. | Grace-period requests remain non-replay-safe; the exact calendar cutoff is not yet set. | Immediate rejection after a coordinated deployment or another explicitly approved grace duration. | Approve Option A, the 30-day duration, start trigger, cutoff date/release, and stale-client message. Status remains pending. |
| Sales payment ownership | Sales alone records initial and follow-up customer payments and their mirrored income rows; Finance reads the income representation once. | Keeps sale balances and receipts consistent and prevents Finance-side double counting. | Sales owns the payment transaction, balance/status, audit, and idempotency; Finance projections must not sum the linked payment again. | Duplicate manual entries remain possible if users bypass the source workflow. | Allow Finance to initiate Sales receipts only through a separately designed source-module command, never as independent writes. | Approve exclusive Sales write authority and the single-count reporting rule. |
| Purchase payment ownership | Purchases alone records supplier payouts and linked expense rows; preserve migration 003 replay behavior unchanged. | Keeps purchase balance/status and supplier payout history together. | Retains the current Purchase event key contract and atomic payment/expense/order/audit flow. | Future cross-module changes could create a second payout path or double count. | A separately approved shared payment service that still enforces Purchases as authoritative owner. | Approve source-module authority and preservation of existing Purchase contract. |
| Finance write boundary | Finance may create/update/archive only standalone manual income and expenses; it may not create payments or mutate source-linked rows. | Provides manual operational capture without desynchronizing Sales/Purchases. | Rejects source IDs in manual payloads and blocks mutation/archive of source-managed rows; corrections go through source workflows. | Manual amounts can still duplicate real-world entries because no source identity exists. | Source-managed correction/reversal workflows designed separately within each originating module. | Approve Finance's limited write authority and correction ownership. |
| Purchase payout classification | Treat the linked purchase payout expense as an operational compatibility record only; do not infer expense recognition, capitalization, or AP settlement. | Keeps existing history visible without asserting a financial treatment not established by policy. | Retains the source-generated expense row; formal reports must separate or qualify the classification. | Recorded expense totals may be mistaken for P&L expenses and distort profit-like interpretations. | Reclassify under a formal inventory/AP accounting policy in a separate approved design. | Obtain product/accounting approval for operational-only treatment or define formal classification. |
| `Inventory Purchase` mapping | Keep `Inventory Purchase` as the existing source-managed category; reserve it from manual category selection. | Maintains recognizable existing operational history and distinguishes purchase-originated entries. | Category remains text; Finance must normalize and reject/reserve this label for manual expenses. | Text labels do not enforce accounting meaning; case/spacing variants could bypass a naive reservation. | Introduce a controlled category catalog only in a separately approved schema scope. | Approve category reservation and case/whitespace matching behavior. |
| Migration 004 schema and indexes | If durable Sales and Finance idempotency is approved, add an additive `financial_write_events` table for `sale_create`, `sale_payment`, `manual_income_create`, and `manual_expense_create`; add income `(id, company_id)` identity; add partial unique `(company_id, payment_id)` indexes for non-null income/expense payment links. No historical event backfill or row rewrite. | Adds replay safety and source-payment link uniqueness without representing historical requests as replayable. | Requires event operation/key/hash/response/reference fields, actor/company scope, unique event key, checks, indexes, and transaction-compatible FKs. | Existing duplicate links can block indexes; premature event retention cleanup reopens duplicate risk. | Keep Finance's no-migration baseline and defer Sales/manual replay guarantees, or split migration work after separate approval. | Approve necessity, operations covered, table/index shape, uniqueness scope, and whether the migration is one artifact or staged. |
| Migration 004 composite tenant constraints | Require tenant-composite identity and references for event actor/resource links. Separately decide whether 004 also adds composite tenant FKs to existing business links such as payment→sale/purchase and income/expense→payment/source; these are not fully specified consistently across the reviewed proposals. | Stronger database enforcement prevents cross-company financial relationships even from future/direct writers. | Requires valid unique referenced keys, preflight checks, lock planning, and possibly broader FK/index changes than the minimum event-table proposal. | Treating event-only FKs as full source integrity leaves existing simple-FK links capable of cross-company mismatch; broad constraints increase migration risk/lock impact. | Enforce ownership in application queries only, or split existing source-link hardening into a separately reviewed migration. | Clarify exact business-table constraints and approve the final constraint inventory before SQL is authored. |
| Migration validation and preflight | Add explicit migration-runner validation for event table and required constraints/indexes; run read-only duplicate-link and cross-company checks; stop for separate reconciliation if conflicts appear. | Fails safely rather than concealing inconsistent history. | Requires validator checks beyond current 001–003 checks and guarded integration coverage. | Current clean preflight covers tested criteria only and does not prove there are no semantic/manual duplicates. | Keep preflight as an operational runbook only, with no automated schema validation. | Approve validation scope, blocking criteria, and reconciliation ownership. |
| Backup, migration failure, and forward recovery | Require recent verified backup and staging/production lock assessment. A failed transactional migration shall leave 004 unapplied. Normal app rollback shall retain event tables and uniqueness constraints; recover with forward fixes. | Protects production data and avoids silently withdrawing replay/integrity guarantees. | Requires backup verification, lock/runtime planning, rollback procedure, checksums, and compensating migration design if a guarantee is intentionally withdrawn. | Index/FK locks or deployment ordering can interrupt writes; dropping replay records/constraints reopens risks. | Defer production migration until a low-risk maintenance window or use separately approved staged/index strategy. | Approve backup standard, deployment sequence, lock window, recovery authority, and forward-only policy. |
| Finance categories | Keep categories as company/type-scoped text derived from active entries; normalize whitespace/case; no catalog in Phase 10. | Allows simple entry without a new administration workflow. | Read values from tenant-scoped income/expense rows and reuse canonical spelling. | Typographical variants and nonstandard labels reduce report consistency. | Fixed allowlist or category catalog, requiring product and possibly schema approval. | Approve free-text-derived policy and normalization/reservation rules. |
| Financial number allocation | Serialize `INC`, `EXP`, and `PAY` allocation per company and UTC year by locking the company row; include soft-deleted values in max calculation. | Keeps references unique without a new counter service. | All source writers must share lock order; transaction holds the company lock during number allocation. | Contention and deadlocks if writers use different lock order; current Sales follow-up generator lacks the company lock. | Counter table/sequences after measured contention, with separately approved schema design. | Approve locking strategy, lock order, and accepted serialization cost. |
| Roadmap sequence | Finance → Reports → User Management/Roles → Settings; move only unfinished admin UI/API backlog out of the older Phase 2 grouping. | Prioritizes Finance/Reports while deferring administrative screens. | Reports depends on stable Finance definitions; Finance already has auth/RBAC/company context dependencies. | Conflicts with older roadmap phase grouping and may shift stakeholder commitments. | Complete User Management/Roles and Settings first or follow the older combined phase plan. | Approve sequence and roadmap reclassification explicitly. |

## 13. Review Outcome and Readiness

### Decisions ready for approval

The proposals are sufficiently described for an owner decision: operational Finance boundary; formal P&L/profit deferral and metric labels; mandatory idempotency for all four write operations; source-module payment ownership; operational-only purchase payout classification; `Inventory Purchase` reservation; company-scoped categories/numbers; migration 004's event-table and per-payment-link objectives; and the proposed roadmap sequence.

“Ready for approval” means the owner can decide; it does not mean approved.

### Decisions requiring clarification

- Option A and a 30-day Sales compatibility window are proposed but not approved. The calendar cutoff date/release and final stale-client message remain unset until the coordinated rollout date is known; any telemetry or retirement criterion also needs owner direction.
- The migration proposals do not consistently state whether 004 must add composite tenant FKs to the existing payment/source business relationships or only to event references. Final constraint inventory must be explicit.
- Confirm whether same key scope `(company_id, actor_user_id, key)` is required for all new Sales/Finance event types and how cross-operation key reuse is constrained.
- Confirm whether Finance implementation is contingent on all four operations receiving durable idempotency in 004, or whether the baseline may ship without Sales replay guarantees.
- Confirm purchase payout accounting presentation and manual restriction of `Inventory Purchase` with the accounting/product owner.
- The prior live preflight is clear for its tested checks, but migration readiness requires a fresh preflight against the target database immediately before any approved migration. It is not a semantic duplicate guarantee.

### Remaining blockers

- No owner approvals are recorded.
- Migration `004_financial_write_events.sql` does not exist and must not be inferred from this plan.
- Sales create and follow-up payment currently have no durable request replay event; a legacy transition therefore cannot claim replay safety.
- Sales follow-up financial number allocation does not yet follow the shared company-row lock proposal.
- 004 composite-constraint scope, validator checks, lock/backup plan, client rollout, and cutoff remain unsettled.
- The live preflight's clean result does not itself authorize schema changes or data reconciliation.

### Final implementation readiness

**NOT READY / NOT AUTHORIZED.** The proposals are ready for owner review, not implementation. Do not start implementation, create/apply a migration, or change data until all required product/accounting, API compatibility, migration-scope, preflight, and operational approvals are explicitly recorded. If the owner approves only a subset, revise the implementation scope and readiness decision before work starts.
