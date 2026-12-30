# BizFlow ERP — Phase 10 Final Owner Approval Checklist

**Status:** All decisions below are **PENDING OWNER APPROVAL**. No item is pre-approved by prior planning documents or this checklist.  
**Purpose:** Consolidate the outstanding product, accounting, API, migration, rollout, and roadmap decisions for an explicit owner decision.  
**Recommendation:** Options marked “Recommended” are proposals, not decisions.  
**Implementation:** Not authorized by this document.

For each item, the owner should record approve/reject, any selected alternative, and any required conditions. A checked box must not be interpreted as approval unless the owner explicitly records the decision.

## 1. Business Policy

### 1.1 Manual Finance entry policy

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Finance may create, update, and archive standalone manual income/expense entries only; it may not create payments, add Sales/Purchase source links, or modify source-managed rows. Source corrections remain in Sales or Purchases.
- **Options:** Approve this separation; or authorize a separately designed Finance command that invokes the source module while the source module remains authoritative.
- **Recommended:** Approve the manual-only boundary. It prevents Finance changes from desynchronizing source order balances and payments.
- **Business risk:** Manual records may still represent a real-world receipt/outflow already recorded elsewhere.
- **Technical risk:** Source ownership must be enforced in every Finance write path and linked rows must remain read-only there.
- **Blocks implementation:** Yes; write permissions, API contracts, and source-managed row behavior depend on this decision.

### 1.2 Manual semantic duplicates

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Accept that Finance cannot reliably identify two manually entered transactions as the same real-world transaction if they use different keys and have no source link.
- **Options:** Accept the limitation; restrict manual entries further; or design a separately scoped reconciliation/reference workflow.
- **Recommended:** Accept for the operational baseline, document the limitation, reject source IDs, and reserve source categories. Idempotency protects retries using the same key; it does not detect independent duplicate entries.
- **Business risk:** Duplicate real-world activity can still appear in the registers and totals.
- **Technical risk:** Amount/date/name similarity is not a reliable duplicate identity and must not be treated as idempotency.
- **Blocks implementation:** Yes; manual-entry product expectations and duplicate handling must be explicit.

### 1.3 Category and report/export policy

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Keep text categories derived per company and entry type; normalize whitespace/case; reserve `Sales Revenue` and `Inventory Purchase` for source-managed entries; defer Finance ledger CSV to Reports.
- **Options:** Use company-scoped text labels; introduce a fixed allowlist/catalog; or allow Finance to export its own ledger.
- **Recommended:** Retain normalized text categories without a catalog in Phase 10; put CSV in Reports as the roadmap documents propose.
- **Business risk:** Free-text categories can fragment reporting; users may expect the mock ledger export.
- **Technical risk:** Normalization and reserved-label matching must be consistent. A category catalog/export endpoint would expand schema and API scope.
- **Blocks implementation:** Yes for final Finance category contract and export affordances; no catalog migration is otherwise required.

## 2. Accounting Scope

### 2.1 Operational Finance vs. double-entry accounting

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Phase 10 is operational income/expense tracking and source-linked transaction history, not double-entry accounting.
- **Options:** Approve operational Finance; or defer Finance until a separately designed accounting system is approved.
- **Recommended:** Approve operational Finance, based on the existing schema, while explicitly deferring the accounting model.
- **Business risk:** Users may mistake an operational register for complete books or audited accounting.
- **Technical risk:** Existing tables lack accounts, journal lines, opening balances, and balanced debit/credit entries; presenting them as a ledger would be misleading.
- **Blocks implementation:** Yes; it sets the module's scope and all supported labels.

### 2.2 Formal P&L, profit margin, and supported metrics

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Defer formal P&L, net-profit margin, balance sheet, cash/bank balances, accrual accounting, AR/AP aging, tax liability, and inventory capitalization. Decide whether to show “recorded net movement” (received income minus paid expenses) with explanatory context or show the two totals separately.
- **Options:** Approve the deferral and show clearly qualified operational metrics; omit the difference KPI; or expand scope only after a separate accounting policy/schema design.
- **Recommended:** Approve deferral, show received income and paid expenses separately, and show recorded net movement only if explicitly labeled not profit.
- **Business risk:** Purchase payout and refund treatment can materially misstate profit-like measures; the PRD's formal P&L expectation would remain unmet.
- **Technical risk:** Current `sale_refund` is not a negative income/reversal entry; there are no account balances or historical order-balance snapshots.
- **Blocks implementation:** Yes; approval is needed for acceptable KPIs and requirement gap.

## 3. Idempotency

### 3.1 Sales creation

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Require `Idempotency-Key` for `POST /api/sales` after the approved compatibility cutoff. The event covers the complete create operation, including sale, items, inventory movement, optional initial payment/income, and audit.
- **Options:** Require durable replay protection; or retain current non-replay-safe behavior and accept duplicate-on-retry risk.
- **Recommended:** Require durable replay protection; a lost response can otherwise produce another sale and repeat stock/payment effects.
- **Business risk:** Without it, an ambiguous retry can duplicate an order, initial receipt, and inventory movement.
- **Technical risk:** Requires stable canonical payload hashing, stored response replay, and atomic event/business/audit writes.
- **Blocks implementation:** Yes if this is a release requirement; relation to migration 004 must be settled.

### 3.2 Sales payments

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Require `Idempotency-Key` for `POST /api/sales/:id/payments` after the approved cutoff. A replay covers payment, linked income, sale paid balance/status, and audit.
- **Options:** Require durable replay protection; or preserve the current retry limitation.
- **Recommended:** Require it; the current endpoint can create another payment/income pair when a committed request is retried and the sale still has a balance.
- **Business risk:** Duplicate receipts inflate received income and paid balance.
- **Technical risk:** Requires exact replay and mismatch conflict handling; the current Sales path lacks an event record and uses unlocked financial number allocation.
- **Blocks implementation:** Yes for a release claiming safe payment retries.

### 3.3 Manual Finance income

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Require a valid key for new `POST /api/finance/income` requests from the first Finance release.
- **Options:** Require durable replay protection from launch; or launch without it and explicitly accept duplicate-on-retry risk.
- **Recommended:** Require it from launch because no legacy request contract exists.
- **Business risk:** A lost response could create a second manual income entry.
- **Technical risk:** Requires canonical normalized entry fields, stored response, retained client key/payload, and atomic event, entry, and audit writes.
- **Blocks implementation:** Yes if replay safety is an acceptance requirement; requires migration 004 or another approved durable store.

### 3.4 Manual Finance expenses

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Require a valid key for new `POST /api/finance/expenses` requests from the first Finance release.
- **Options:** Require durable replay protection from launch; or launch without it and explicitly accept duplicate-on-retry risk.
- **Recommended:** Require it from launch for the same reason as manual income.
- **Business risk:** A lost response could create a second manual expense.
- **Technical risk:** Requires canonical normalized expense fields, stored response, retained client key/payload, and atomic event, expense, and audit writes.
- **Blocks implementation:** Yes if replay safety is required; requires migration 004 or another approved durable store.

### 3.5 Exact Idempotency-Key scope and conflict rules

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Use one event key uniqueness scope for the four operations:
  `(company_id, actor_user_id, idempotency_key)`.
  Put operation type, route/resource identity, canonicalization version, and normalized request data in the server-generated SHA-256 request fingerprint. Exact same-scope replay returns stored status/body; reuse for a different operation, resource, or payload returns `409`.
- **Options:** Adopt the proposed company+actor+key scope across all four operations; use company+key only; or partition uniqueness by operation/resource (which changes key-reuse behavior).
- **Recommended:** Adopt `(company_id, actor_user_id, idempotency_key)` across the four operations and enforce cross-operation reuse as a `409`. This follows the proposed event schema and prevents the same actor's key from silently identifying multiple writes in a company.
- **Business risk:** A scope too broad may reject otherwise independent submissions; a scope too narrow can allow accidental key reuse and duplicate effects.
- **Technical risk:** Must define whether key reuse across operation types conflicts, ensure `operation` and path IDs are fingerprinted, and handle uniqueness races transactionally. Existing Purchase replay remains separate with its `(company_id, idempotency_key)` uniqueness contract.
- **Blocks implementation:** Yes; migration unique keys and application lookup/replay behavior cannot be finalized without this decision.

## 4. Sales Compatibility

### 4.1 Option A: 30-day legacy window and mandatory cutoff

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Coordinate key-retaining Sales client rollout and key-aware server handling, then allow a 30-day compatibility window beginning when that coordinated release makes both available. Missing-key requests during the window may be accepted only as explicitly non-replay-safe. After cutoff, `Idempotency-Key` is mandatory for Sales creation and payments; requests without it are rejected with `400`.
- **Options:** Option A with 30 days; a different explicit grace period; or immediate rejection after coordinated rollout.
- **Recommended:** Option A as already proposed, because it avoids breaking stale clients without implying keyless replay safety.
- **Business risk:** Keyless requests during the window retain duplicate-on-retry risk; a poorly communicated cutoff disrupts stale clients.
- **Technical risk:** Requires coordinated client/server release, stable pending-key/payload retention, a cutoff calculation and enforcement, and actionable stale-client errors.
- **Blocks implementation:** Yes for server enforcement and production rollout. Exact calendar date and final cutoff message remain unset until release timing is known.

## 5. Payment Ownership

### 5.1 Sales and Purchases remain authoritative; Finance is manual-only

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Sales alone records customer payments and mirrored income; Purchases alone records supplier payouts and mirrored expenses; Finance creates only standalone manual income/expenses. Each payment-linked transaction appears once in Finance totals via its income/expense row, never again via `payments`.
- **Options:** Approve strict source-module ownership; or design a shared command/service that still delegates authoritative writes and idempotency to the source module.
- **Recommended:** Approve strict source ownership and single-count reporting. Preserve the existing Purchase event contract and migration 003 unchanged.
- **Business risk:** Multiple write authorities can desynchronize order balances, payment history, and reports or double count transactions.
- **Technical risk:** Finance must reject source IDs, restrict linked-row mutations, and join linked context tenant-safely. Sales/Purchase writes and audit/events must remain atomic.
- **Blocks implementation:** Yes; it governs API and permission design.

## 6. Purchase Classification

### 6.1 `Inventory Purchase` compatibility mapping

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Continue to represent existing purchase payouts as linked expense rows categorized `Inventory Purchase` for operational traceability only; do not treat the category as proof of P&L expense recognition, inventory capitalization, or AP settlement. Reserve the category from manual Finance expense entry.
- **Options:** Approve operational-only mapping; adopt a formal accounting classification after separate accounting design; or change the operational representation under an approved migration.
- **Recommended:** Keep the existing mapping operational-only and defer accounting classification until policy and schema are approved.
- **Business risk:** Including purchase payouts as ordinary expenses may misstate profit; hiding them would reduce operational visibility.
- **Technical risk:** Existing payout rows are in `expenses`; reports must qualify or segregate them. Text category reservation must normalize case/spacing.
- **Blocks implementation:** Yes for Finance's expense totals, category UI, and source-managed row behavior.

## 7. Numbering

### 7.1 Company-scoped financial number allocation

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Allocate `INC-YYYY-NNNN`, `EXP-YYYY-NNNN`, and `PAY-YYYY-NNNN` per company and UTC year by locking the company row before source/order/entry rows; include soft-deleted rows in the maximum; perform allocation and writes in one transaction; preserve unique indexes as final guards.
- **Options:** Use company-row serialization; or introduce a counter table/sequence after measuring contention.
- **Recommended:** Use company-row serialization as the simplest current-schema approach, with one lock order across Sales, Purchases, and Finance.
- **Business risk:** Number collisions undermine auditability; serialization may constrain throughput for a busy company.
- **Technical risk:** Purchase payment already locks company before allocation, but Sales follow-up payments currently lock a sale and use unlocked `MAX + 1` payment/income generators. Lock-order mismatch risks collisions/deadlocks.
- **Blocks implementation:** Yes for reliable financial references. Align Sales payment allocation before claiming the strategy is implemented.

## 8. Migration Safety

### 8.1 Migration 004 schema and key constraints

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** If durable replay is required, create a forward-only additive `004_financial_write_events.sql` with `financial_write_events`; operation domains `sale_create`, `sale_payment`, `manual_income_create`, `manual_expense_create`; stored request hash/status/body; scoped unique event key; operation-specific references/checks; income `(id, company_id)` identity; and partial unique per-company payment-link indexes for income and expenses.
- **Options:** One migration for all four operations; split into separately approved migrations; or defer replay guarantees/migration and accept documented retry risks.
- **Recommended:** One additive migration if all four idempotency operations are approved, with no historical event backfill or business-row rewrite.
- **Business risk:** Without durable events, ambiguous POST retries can duplicate operations; invalid historical links can block integrity enforcement.
- **Technical risk:** Event reference shapes and index predicates need exact definition. In particular, resolve whether per-payment uniqueness covers all non-null historical links or only active rows.
- **Blocks implementation:** Yes if key enforcement depends on this schema. The migration file does not exist.

### 8.2 Composite tenant constraints

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Specify all composite tenant FKs required in 004: event actor→membership and event resource references to sale/payment/income/expense are proposed; also decide whether to harden existing business links such as payment→sale/purchase, income→sale/payment, and expense→supplier/payment.
- **Options:** Add composite FKs to all relevant existing business links in 004; constrain only event references and enforce existing-link ownership in application code; or separate broader source-link hardening into another migration.
- **Recommended:** Require composite tenant FKs for event references and explicitly inventory existing source relationships; add those broader constraints in 004 only if preflight, schema keys, and lock analysis support them. Do not silently treat event-only constraints as full source integrity.
- **Business risk:** Cross-company references can expose or associate another tenant's financial data.
- **Technical risk:** Referenced composite keys, existing simple FKs, preflight repair policy, index creation, and lock duration must be resolved. Preflight found no tested mismatches, but this is not proof of absence.
- **Blocks implementation:** Yes before migration SQL is authored.

### 8.3 Preflight, migration validation, and testing

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Require fresh read-only duplicate `(company_id, payment_id)` and cross-company checks against the target database; stop for separately approved reconciliation if conflicts exist; add migration-runner validation for 004 table/index/constraint presence; and test replay, mismatch, concurrency, tenant isolation, audit rollback, and cutoff behavior.
- **Options:** Make both SQL preflight and schema validation blocking gates; use only a documented operational preflight; or split checks into a separately approved deployment gate.
- **Recommended:** Make fresh preflight and post-migration schema validation mandatory gates. Never auto-rewrite or deduplicate historical records.
- **Business risk:** Existing inconsistencies could remain or block migration; the prior “clean” findings cover only tested criteria.
- **Technical risk:** Current runner has no 004-specific validator; the prior report does not verify semantic duplicates or future/other environment data.
- **Blocks implementation:** Yes for migration execution and production readiness.

### 8.4 Backup, lock, rollback, and forward recovery

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Require a recent verified backup, staging rehearsal, index/FK lock and runtime assessment, approved production window, and forward-recovery plan. Normal application rollback retains migration 004 tables, replay events, and uniqueness/tenant constraints. Intentional removal requires a separately approved compensating forward migration; retain events while replay guarantees are promised.
- **Options:** Adopt this forward-only policy; or permit a destructive rollback only after explicit withdrawal of replay/integrity guarantees and separate approval.
- **Recommended:** Keep schema/event guarantees on application rollback and correct defects forward. A failed transactional migration should leave 004 unapplied.
- **Business risk:** Removing event history reopens retry duplicates; dropping constraints restores cross-company/link risks; production interruption can affect financial writes.
- **Technical risk:** Lock-heavy DDL, backup recoverability, deployment order, old-code downgrade behavior, and event retention are not yet operationally defined.
- **Blocks implementation:** Yes for any migration deployment; no migration is authorized now.

## 9. Roadmap

### 9.1 Phase sequence and backlog reclassification

- [ ] **PENDING OWNER APPROVAL**
- **Approve:** Finance → Reports → User Management/Roles → Settings, moving unfinished administrative UI/API backlog out of the older Phase 2 grouping. Finance uses existing auth/RBAC/company context; Reports follows stable Finance semantics.
- **Options:** Approve the proposed order; complete User Management/Settings first; or retain the older combined phase plan.
- **Recommended:** Approve the proposed sequence; it matches the PRD/page map and does not make unfinished admin screens a technical prerequisite for Finance.
- **Business risk:** Changes stakeholder timing and conflicts with older roadmap grouping.
- **Technical risk:** Reports depends on stable Finance date/category/status definitions; no direct Finance dependency on the later admin screens is identified.
- **Blocks implementation:** Yes as a roadmap authorization; Reports and later phases depend on the accepted sequence.

## 10. Decision Summary and Authorization

### Ready for owner decision

The recommendations above are sufficiently described for an explicit approve/reject/modify decision. This means ready for decision, not approved.

### Unresolved technical questions requiring answers before implementation

- Is the event uniqueness constraint exactly `(company_id, actor_user_id, idempotency_key)` across all four operations, with cross-operation reuse returning `409`?
- Are event operation/resource identities included in the hash and/or separately constrained, and how are canonicalization versions and defaulted values represented?
- Does the partial unique `(company_id, payment_id)` rule include soft-deleted linked rows or only active rows?
- Which existing business relationships receive composite tenant FKs in 004, beyond the event-table references?
- Is 004 a prerequisite for Phase 10, or may any subset of Finance/Sales ship without durable replay protection?
- What exact shared company/source row lock order will Sales use for `PAY`/`INC` allocation, and how will deadlocks be prevented?
- What are the verified backup requirement, DDL lock window, staged rollout, and forward-recovery procedures?
- What is the actual coordinated Sales release date and resulting calendar cutoff date for the proposed 30-day window?

### Final status

No owner approval is recorded by the reviewed documents. Do not begin implementation, author/apply migrations, change database records, or deploy on the basis of this checklist.

**NOT AUTHORIZED FOR IMPLEMENTATION — PENDING EXPLICIT OWNER APPROVAL.**
