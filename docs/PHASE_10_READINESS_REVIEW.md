# BizFlow ERP - Phase 10 Implementation Readiness Review

**Status:** Not ready / not authorized  
**Review basis:** Phase 10 Final Implementation Plan, Decision and Migration Review, Financial Data Preflight Report, and Owner Decisions  
**Approval status:** All product, accounting, migration, rollout, and roadmap decisions below remain **PENDING OWNER APPROVAL** unless subsequently recorded by the owner. This review records no approval.  
**Scope:** Planning review only. No application source code, migration, database record, dependency, seed, or deployment was changed.

## 1. Executive Decision

Phase 10 is **not ready for implementation**. The proposed operational Finance boundary and engineering direction can be presented for approval, but owner decisions remain pending, migration 004 does not exist, Sales create/payment writes do not yet have durable replay protection, and migration constraints and rollout details are not fully resolved.

The prior live preflight reported clean results for its tested duplicate and tenant-reference checks and migrations 001–003 applied. It did not inspect or authorize migration 004, establish semantic duplicate absence, or replace a fresh preflight against the target database immediately before any approved migration.

## 2. Unresolved Owner Decisions

Every item in this section is **PENDING OWNER APPROVAL**:

1. **Accounting scope:** Accept operational income/expense tracking instead of double-entry accounting, or require a separate accounting design before Finance.
2. **Formal P&L:** Accept deferral of formal P&L, audited statements, balance sheet, cash/bank balances, accrual accounting, aging, tax liability, and inventory capitalization reporting.
3. **Profit and margin terminology:** Decide whether to show “recorded net movement” at all, and approve its explanatory labels. It must not be presented as profit or profit margin under the proposal.
4. **Sales creation replay protection:** Require durable idempotency for `POST /api/sales` across sale, items, stock movement, any initial payment/income, and audit writes.
5. **Sales payment replay protection:** Require durable idempotency for `POST /api/sales/:id/payments` across payment, income, balance/status, and audit writes.
6. **Manual Finance replay protection:** Require keys immediately for first-release `POST /api/finance/income` and `POST /api/finance/expenses`, or explicitly accept duplicate-on-retry risk.
7. **Legacy Sales policy:** Approve Option A: coordinated key-aware client/server rollout followed by a 30-day compatibility window. The window is proposed to begin when the coordinated release makes key-aware client/server handling available. Requests without keys during the window remain non-replay-safe.
8. **Sales cutoff:** Set the actual coordinated release date, calendar cutoff date, announcement and stale-client message. After the 30-day window, missing keys are proposed to be rejected with `400`. No calendar date is recorded or approved.
9. **Idempotency scope:** Approve the proposed company/actor/key uniqueness scope and the operation/resource/payload conflict behavior described in Section 3.
10. **Payment ownership:** Approve Sales-only ownership of customer payments, Purchases-only ownership of supplier payouts, and Finance-only manual income/expense writes.
11. **Purchase classification:** Approve `Inventory Purchase` as an operational compatibility mapping only, without implying expense recognition, inventory capitalization, or AP settlement.
12. **Category policy:** Approve company/type-scoped text categories, normalization, and reserving `Sales Revenue` and `Inventory Purchase` from manual entry.
13. **Manual duplicate semantics:** Acknowledge that source-field restrictions and reserved categories cannot identify a semantically duplicate standalone entry created under a different key; decide whether this residual risk is acceptable.
14. **Report/export ownership:** Confirm Finance does not implement ledger CSV export and that CSV belongs to the later Reports phase.
15. **Number allocation:** Approve company-row locking, UTC-year numbering, archived-number retention, shared lock ordering, and the resulting serialization cost.
16. **Migration 004 scope:** Approve the event table, event domains, per-payment link indexes, composite identity/reference constraints, and whether the migration covers all four new Sales/Finance event operations.
17. **Existing source-link constraints:** Resolve whether 004 must add composite tenant FKs to the existing payment/source relationships or only to event references. Current proposals do not define this consistently.
18. **Migration safety:** Approve required validation, fresh preflight and conflict handling, lock assessment, verified backup standard, deployment window, and forward-recovery policy.
19. **Migration contingency:** Decide whether Finance may ship without Sales replay protection or whether all four idempotent write operations and migration 004 are release prerequisites.
20. **Roadmap:** Approve Finance → Reports → User Management/Roles → Settings and the proposed reclassification of unfinished administrative backlog from older roadmap phases.
21. **Event retention and rollback:** Approve retaining replay records for as long as replay is promised and retaining constraints/events during normal application rollback. Any removal requires a separately approved forward migration.

## 3. Proposed Idempotency Contract and Exact Key Scope

The following is the proposal in the reviewed documents, not an approved contract:

**Uniqueness scope for each of the four new event operations:**

`(company_id, actor_user_id, idempotency_key)`

This is the proposed unique event-key scope, not the request hash. The operation type, route/resource identity, canonicalization version, and normalized request fields belong in the server-generated canonical request fingerprint. A key reused within the same company and actor for a different operation, resource, or payload is proposed to return `409`; exact matching replay returns the stored status and response body without repeating business or audit writes.

| Write operation | Proposed endpoint policy | Proposed identity included in the fingerprint |
|---|---|---|
| Sales creation | Require a valid key after the approved 30-day compatibility cutoff. | `sale_create`, normalized sale/customer/date/discount/tax/payment fields and notes, plus line items in stable product-ID order with normalized quantities and monetary values. Covers initial payment/income and inventory effects. |
| Sales payment | Require a valid key after the approved 30-day compatibility cutoff. | `sale_payment`, `saleId`, normalized exact two-decimal amount, payment method, reference, notes, and canonicalization version. |
| Manual Finance income | Require a key from the first Finance release. | `manual_income_create`, normalized category/title/source, amount, date/status/default, method, reference, and notes. |
| Manual Finance expense | Require a key from the first Finance release. | `manual_expense_create`, normalized category/title/vendor, amount, date/status/default, method, reference, and notes. |

Common proposed rules: use the Purchase-compatible opaque key format of 1–128 characters; hash validated canonical JSON with SHA-256; use stable defaults and decimal strings; store the original HTTP status/body in the same transaction as the business and audit rows; replay exact matches; return `409` for same-scope mismatches; and keep client key plus immutable request payload across timeouts. Manual Finance endpoints are new, so no legacy keyless window is proposed for them.

The existing Purchases replay contract is separate and remains `(company_id, idempotency_key)` in its existing Purchase event table. No change to migration 003 or Purchase key behavior is proposed.

## 4. Legacy Sales Compatibility Policy

**Proposed Option A — PENDING OWNER APPROVAL:**

1. Release key-retaining Sales clients and key-aware server handling through a coordinated rollout.
2. Start the proposed 30-day compatibility window when that coordinated release makes key-aware client and server handling available.
3. During the window, legacy requests without `Idempotency-Key` may be accepted only as a temporary compatibility measure and shall be identified as non-replay-safe.
4. At the end of the window, require a valid key for both `POST /api/sales` and `POST /api/sales/:id/payments`; reject requests without it with `400` and a clear reload/update message.
5. Calculate and publish the calendar cutoff from the actual coordinated release date before enforcement. The date is currently unset.

This does not make keyless requests during the window replay-safe. If the owner rejects Option A, the rollout policy and readiness review must be updated before implementation.

## 5. Payment Ownership and Expense Classification

**Proposed, pending owner approval:**

- **Sales:** sole writer for initial and follow-up customer payments and corresponding `income` rows. Finance reads the income representation once and does not add the matching payment to income totals.
- **Purchases:** sole writer for supplier payouts and linked `expenses` rows. Preserve migration 003 and its Purchase replay contract. Finance reads the expense representation once and does not add the matching payment to expense totals.
- **Finance:** creates and manages standalone manual income and expenses only. It must not create payments, add source links, or edit/archive source-managed Sales/Purchase rows. Source corrections belong to the originating module.
- **Purchase expense classification:** existing supplier payout expenses under `Inventory Purchase` are operational compatibility records. The category alone does not determine accounting treatment as an expense, inventory asset, or AP settlement.
- **Manual categories:** reserve `Inventory Purchase` (and `Sales Revenue`) for source-managed entries; normalize text case/spacing consistently. Text categories are not a controlled accounting catalog.

Risks include double counting mirrored payment/ledger rows; Finance edits desynchronizing source order balances; and misrepresenting purchase payouts as P&L expenses. Manual entries can still describe a real-world source transaction; key-based idempotency does not detect semantic duplicates created under different keys.

## 6. Migration 004 Review

`database/migrations/004_financial_write_events.sql` is **absent**. No SQL has been authored or applied. Its final exact scope remains **PENDING OWNER APPROVAL**.

Proposed requirements, conditional on approval:

- Add `UNIQUE (id, company_id)` to `income` for composite tenant references.
- Add partial unique indexes on `(company_id, payment_id)` for `income` and `expenses` when `payment_id IS NOT NULL`, enforcing at most one mirrored entry per source payment.
- Create `financial_write_events` with company, actor, operation, key, SHA-256 request hash, stored HTTP status/body, nullable source/result references, and creation time.
- Enforce unique `(company_id, actor_user_id, idempotency_key)`, valid operation/key/hash/status, and operation-specific reference shapes.
- Add composite tenant FKs to actor membership and event-referenced sales, payments, income, and expenses.
- Add indexes needed for tenant-scoped event lookup/replay.
- Cover `sale_create`, `sale_payment`, `manual_income_create`, and `manual_expense_create`, if owner approves all four as Phase 10 requirements.
- Do not backfill historical requests, rewrite existing business rows, or deduplicate data automatically.
- Preserve existing Purchase event tables and replay behavior unchanged.

**Important unresolved constraint scope:** the owner-decision document identifies uncertainty about whether 004 also adds composite tenant foreign keys to existing business relationships—such as `payments` to sale/purchase and `income`/`expenses` to payment/source—or only adds tenant FKs from the event table. This inventory must be explicit before SQL is written. Composite constraints and link indexes must be supported by clean preflight findings.

### Migration validation, rollout, and recovery

- Perform a fresh, read-only duplicate `(company_id, payment_id)` and cross-company-link preflight on the target database immediately before any approved migration. The existing report found no conflicts only for its tested criteria; it cannot prove absence of semantic duplicates.
- If conflicts are found, stop for a separately approved reconciliation decision; do not silently repair in migration 004.
- Add migration-runner validation for the new event table and required constraints/indexes. Existing runner has migration status/checksum/transaction behavior, but 004-specific validation is absent.
- Assess table size, index/FK lock impact, staging behavior, transaction duration, production window, and a recent verified backup before production approval.
- On migration failure, transactional rollback should leave 004 unapplied. Normal application rollback should retain event rows, event table, and uniqueness/tenant constraints. Use forward fixes for corrections.
- Do not delete replay events or drop integrity constraints while the replay guarantee is promised. Any later intentional withdrawal requires separate approval and a compensating forward migration.
- Downgrading to pre-idempotency Sales code restores duplicate-on-retry risk until key-aware code is active again.
- Add guarded integration tests for exact replay, mismatch, concurrent requests, tenant/actor scope, audit rollback, number allocation, constraints, and missing-key behavior/cutoff.

## 7. Company-Scoped Number Allocation

The proposal is to allocate `INC-YYYY-NNNN`, `EXP-YYYY-NNNN`, and `PAY-YYYY-NNNN` separately by company and UTC year:

1. Begin the transaction and lock the company row before locking the source/order/entry rows.
2. Calculate the next number from that company's existing rows while the lock is held.
3. Include soft-deleted rows in the maximum so archived references are never reused.
4. Insert all associated business rows, audit records, and idempotency events in that transaction.
5. Retain the company-scoped unique indexes as final guards, and use the same lock order across Sales, Purchases, and Finance.

This minimizes schema changes but serializes number-generating writes for a company. The reviewed implementation evidence says the Purchase payment path already takes the company lock, while the Sales follow-up payment path locks a sale and uses unlocked `MAX + 1` payment/income allocation. Aligning lock order and preventing deadlocks is an implementation blocker. A counter-table/sequence alternative requires separate approval if measured contention justifies it.

## 8. Dependencies and Implementation Blockers

### Existing dependencies reported as present

- Authentication, active company membership/context, permission loading, and Finance permissions.
- Existing Sales and Purchases modules, financial tables, activity logging, and purchase replay protection.
- Company currency/tax settings and tenant context.
- Prior read-only preflight: migrations 001–003 applied; counts reported as payments 3, income 2, expenses 3, sales 2, purchases 2, purchase payment events 0; no tested duplicates or cross-company links found.

These are not owner approvals or a guarantee about another database/environment.

### Blockers

- All proposed owner decisions remain pending.
- Migration 004 is missing; final schema and existing business-link composite FK scope are unresolved.
- Current Sales create and follow-up payment endpoints have no durable request replay event.
- Option A's 30-day window is proposed, but the coordinated release date, calendar cutoff, messaging, and any telemetry/retirement criterion are not set.
- The Sales follow-up number allocator does not follow the proposed shared company-row lock strategy.
- Purchase expense accounting presentation and manual restriction of `Inventory Purchase` require product/accounting approval.
- Migration-specific validation, fresh preflight, lock analysis, verified backup, forward recovery, and deployment sequencing are not approved.
- It is unresolved whether Phase 10 may proceed without the four event operations in migration 004.
- Finance APIs and UI are not implemented; Reports, User Management/Roles, and Settings remain later roadmap work.

## 9. Prioritized Implementation Checklist

All work below is conditional on explicit owner approval. This checklist is not authorization to begin.

### P0 — Resolve decisions and freeze scope

- [ ] Record owner decisions on operational accounting scope, P&L deferral, metric terminology, source ownership, expense classification, category rules, numbering, and roadmap.
- [ ] Approve or reject mandatory idempotency for the four operations and decide whether migration 004 is a Finance release prerequisite.
- [ ] Approve Option A and 30-day duration; set the coordinated release trigger, calendar cutoff, stale-client response, and rollout communications.
- [ ] Decide whether manual semantic duplicates are an accepted limitation and confirm ledger CSV remains a Reports responsibility.
- [ ] Freeze key scope, canonical payload/version rules, cross-operation key reuse, and exact 004 composite constraint inventory.

### P1 — Establish safe data and migration path

- [ ] Run a fresh read-only preflight against the target DB; stop for separate reconciliation approval if duplicates or tenant mismatches are found.
- [ ] Finalize migration 004 table, indexes, composite FKs, checks, and transaction requirements; do not backfill or rewrite history.
- [ ] Add/confirm migration runner validation and guarded migration/integration tests.
- [ ] Assess lock duration, data size, backup verification, staging rollout, production window, and forward-recovery procedure.

### P2 — Make Sales rollout replay-safe

- [ ] Implement client-generated stable keys and retained immutable pending payloads for sale creation and follow-up payments.
- [ ] Implement key-aware server event handling for complete Sales transactions with exact replay and `409` mismatch behavior.
- [ ] Deploy the coordinated client/server release; monitor/communicate the proposed non-replay-safe compatibility window as approved.
- [ ] Enforce mandatory keys only after the approved 30-day cutoff; reject missing/invalid keys.
- [ ] Align Sales payment number allocation with the company-row lock order.

### P3 — Implement Finance backend and transaction guarantees

- [ ] Build tenant-scoped API/repository/validation/RBAC services for manual income, expenses, registers, categories, transaction history, and summary.
- [ ] Require keys from first release for manual income/expense creates if approved; atomically commit entry, audit, and event.
- [ ] Enforce source ownership, source-managed row immutability, category normalization/reservations, and single-count payment projections.
- [ ] Implement shared per-company number allocation and same lock order; preserve Purchase behavior.

### P4 — Implement Finance UI, verify, then follow roadmap

- [ ] Build Finance screens with accurate operational labels, permission states, tenant reset, error/empty/loading states, and 375/768/1440px responsive behavior.
- [ ] Run Finance integration tests, replay/tenant/RBAC/concurrency checks, regression suite, frontend production build, and migration validation in approved safe environments.
- [ ] Implement Reports after Finance semantics are stable; then User Management/Roles; then Settings, if the roadmap sequence is approved.

## 10. Final Readiness

- **Files created/modified:** `docs/PHASE_10_READINESS_REVIEW.md` created only.
- **Remaining owner decisions:** All items in Section 2; each remains **PENDING OWNER APPROVAL**.
- **Implementation blockers:** Missing approval, absent migration 004, unresolved tenant-constraint inventory, incomplete Sales replay/key rollout, unaligned Sales number locking, and unapproved preflight/backup/lock/recovery procedures.
- **Phase 10 ready for implementation?** **No. NOT READY / NOT AUTHORIZED.** The proposals and checklist are ready for owner review only. Stop until explicit approvals are recorded and the remaining technical/data gates are resolved.
