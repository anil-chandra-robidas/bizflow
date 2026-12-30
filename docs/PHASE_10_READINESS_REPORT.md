# BizFlow ERP - Phase 10 Readiness Report

**Status:** Planning only
**Proposed Phase 10 module:** Finance Management (operational income, expense, and transaction history)
**Readiness recommendation:** CONDITIONALLY READY - scope and accounting-policy approval required
**No implementation, migration, database operation, or deployment was performed for this report.**

## 1. Executive Summary

Finance Management is the strongest next module candidate following the approved Phase 9 HR and Department completion. The PRD's Finance requirements follow Employee Management and precede Reports; the page map places the finance Stitch screens immediately after HR. The prior next-phase plan explicitly says HR can be delivered before finance/report work.

Finance is not implemented as a module in the current codebase: the finance frontend routes render a placeholder, and there are no finance backend routes, controllers, services, repositories, validators, or finance integration tests. The underlying `income`, `expenses`, and `payments` tables do exist, and sales and purchase flows already write related financial rows. Existing dashboard code also calculates cash-received income and paid expenses, but that is not a Finance API or ledger.

The recommended baseline is operational finance management over existing income and expense entries, with a read-only, unified transaction history. The current schema does **not** support the Stitch mock's audited double-entry journal, account balances, payroll, or reliable operating-cash balance. The Phase 8 report also leaves purchase payout accounting classification unresolved. Therefore, the phase is not unconditionally implementation-ready until the product owner approves its accounting model and the treatment of automatically generated entries.

## 2. Confirmed Phase 10 Scope

Subject to the decisions in Section 14, the requirements-supported baseline is:

- Finance overview using values derived from existing company financial and sales/purchase data.
- Expense directory and recording/edit/archive flows supported by the existing `expenses` columns.
- Income directory and manual income recording, as represented in the PRD and page map.
- A unified transaction history over eligible `income` and `expenses` records.
- Existing payments surfaced through their linked income/expense representations; actual sale and purchase payments continue to be recorded through their existing modules.
- Company-scoped access, existing finance RBAC permissions, transactional writes, audit logging, filters/date ranges, pagination, loading/error/empty states, and responsive layouts.

Dashboard calculations may be reused or aligned, not duplicated with different accounting semantics. Income/expense totals must not count `payments` a second time when those payments already have corresponding income/expense rows.

## 3. Out-of-Scope Features

The requirements and current schema do not establish support for:

- Double-entry accounting, journal postings, chart of accounts, account balances, or bank reconciliation.
- Payroll, payroll disbursement, employee salary payments, or recurring payroll transactions.
- Accrual accounting, accounts-payable bills, supplier invoice due-date workflows, or accounts-receivable aging beyond existing sales balances.
- Receipt/file attachments, expense approval workflows, reimbursement approval, or additional expense statuses not represented in the schema.
- A new expense-category catalog or editable category-management module.
- New payment workflows; payment recording remains in Sales and Purchases.
- Reports Hub, CSV report export, user/role administration, or settings.
- Any mock/sample financial values that are not backed by tenant data.

The Stitch screen may be visually adapted, but unsupported concepts must be omitted or labeled unavailable rather than shown as persisted business facts.

## 4. Stitch Screen Mapping

| Stitch reference | Route | Proposed page | Source/API | Notes |
|---|---|---|---|---|
| `l1._bizflow_finance_overview` | `/finance` | Finance overview | `GET /api/finance/summary`, `GET /api/finance/transactions` | Use supported income, expense, receivable/payable, and transaction values. The mock operating-cash balance and target margin are not supported facts. |
| `l2._bizflow_expense_tracking` | `/finance/expenses` | Expense tracking | `GET/POST /api/finance/expenses`, `PUT/DELETE /api/finance/expenses/:id` | Existing fields support category, vendor, date, method, amount, status, and notes. No receipt attachments or approval states exist. |
| `l3._bizflow_general_ledger` | `/finance/ledger` | Unified transaction history | `GET /api/finance/transactions`, `GET/POST /api/finance/income` | Adapt the mock double-entry ledger to a single-entry operational income/expense history. Debit/credit account balances and account codes are not backed by schema. |

These are real Stitch exports under `design-reference\l1._bizflow_finance_overview`, `l2._bizflow_expense_tracking`, and `l3._bizflow_general_ledger`. `PAGE_MAPPING.md` assigns the routes and APIs shown above. The exported screens contain example financial figures and account/journal details; those examples are design-only and must not be presented as live data.

## 5. Frontend Implementation Plan

Create a finance feature following existing React/Redux patterns:

- `client/src/features/finance/services/financeApi.js`
- `client/src/features/finance/store/financeSlice.js`
- `client/src/features/finance/pages/FinanceOverviewPage.jsx`
- `client/src/features/finance/pages/ExpenseTrackingPage.jsx`
- `client/src/features/finance/pages/GeneralLedgerPage.jsx`

Replace the `/finance/*` placeholder routes with the mapped routes and retain the existing permission guards. Use shared `PageHeader`, `StatCard`, `DataTable`, `FilterBar`, `Pagination`, `Modal`, `ConfirmDialog`, `LoadingSpinner`, `EmptyState`, and `AlertBanner` patterns. Keep filter/pagination state and clear tenant-specific finance state on company switch, logout, and forced session clear, following current feature slices.

Use the existing design system and responsive behavior at 1440px, 768px, and 375px. Avoid clipped wide tables on mobile. Show only real data; do not infer an operating-cash balance from transaction rows without an approved opening-balance/account model.

## 6. Backend API Plan

No finance endpoints currently exist. The following contracts are mapped by `PAGE_MAPPING.md`; they should be implemented through the existing routes → controllers → services → repositories → native parameterized SQL architecture.

| Method | Endpoint | Purpose | Permission |
|---|---|---|---|
| `GET` | `/api/finance/summary` | Date-filtered finance overview totals | `finance:read` |
| `GET` | `/api/finance/transactions` | Unified income/expense history | `finance:read` |
| `GET` | `/api/finance/expenses` | Expense directory | `finance:read` |
| `POST` | `/api/finance/expenses` | Record an expense | `finance:create` |
| `PUT` | `/api/finance/expenses/:id` | Update an eligible expense | `finance:update` |
| `DELETE` | `/api/finance/expenses/:id` | Soft-archive an eligible expense | `finance:delete` |
| `GET` | `/api/finance/income` | Income records | `finance:read` |
| `POST` | `/api/finance/income` | Record income | `finance:create` |

Date range, category, status, search, sort, and pagination parameters should follow the established API conventions and validated query contracts. The page map does not define income update/delete endpoints; do not add them without separate approval. CSV export appears in the `l3` design, while the PRD assigns CSV reporting to Reports; decide whether it belongs in Finance or the later Reports module before committing an API contract.

Manual income/expense writes should be atomic with their audit rows. Service validation must enforce positive monetary amounts, valid dates/statuses/payment methods, and allowed source links. Existing linked sale/purchase/payment records should not be mutated through finance endpoints until their treatment is approved.

Suggested files:

- `server/src/routes/finance.routes.js`
- `server/src/controllers/finance.controller.js`
- `server/src/services/finance.service.js`
- `server/src/repositories/finance.repository.js`
- `server/src/validators/finance.validator.js`
- Register `/finance` in `server/src/routes/index.js`
- `server/tests/finance.test.js`

These are planning recommendations, not created files.

## 7. Database Impact Analysis

### Existing tables relevant to baseline

- `income`: company, number, category, title/source, optional `sale_id`/`payment_id`, amount/date/method/status/notes, recorder, soft-delete fields.
- `expenses`: company, number, category, title/vendor, optional `supplier_id`/`payment_id`, amount/date/method/status/notes, recorder, soft-delete fields.
- `payments`: sale receipt, purchase payout, and sale refund records, with company, amount, method, date, status, and linked sale or purchase.
- `sales`, `purchases`, `customers`, `suppliers`, `company_memberships`, and `activity_logs` provide source, party, actor, and audit context.

`database/schema.sql` and migration `001_initial_schema.sql` define these tables and indexes. Migrations `002` and `003` add purchase receipt/payment replay records; they do not add a Finance module. Phase 8/9 reports state that migrations 001-003 are applied and migration validation found 21/21 initial tables.

### Migration decision

**No new migration is required for the PRD-supported baseline** of reading and recording income/expenses using their existing columns. This planning review did not execute migration commands or query either database.

A separately approved schema change would be needed for such additions as a category catalog, chart of accounts, journal-entry lines, account balances/opening balances, attachment metadata, approval state, or stronger composite tenant FKs. None is proposed for this baseline.

The current foreign keys on several finance source links are not composite tenant foreign keys: `income.sale_id`/`payment_id` and `expenses.supplier_id`/`payment_id` use simple references. `expenses` has composite identity uniqueness from migration 003, but the schema does not enforce that every optional source reference belongs to the same company. Finance repository/service checks must enforce company ownership for each link. Existing `payments` has a composite `(id, company_id)` key and `recorded_by` membership FK; sales/purchases also expose company-scoped composite identity.

## 8. Permission and Security Matrix

Use the existing seeded permission catalog without changing permissions:

| Permission | Intended Finance access |
|---|---|
| `finance:read` | Summary, transaction history, income and expense lists |
| `finance:create` | Record income and expenses |
| `finance:update` | Update expenses supported by the mapped API |
| `finance:delete` | Soft-archive eligible expenses |

The seed assigns all permissions to Super Admin and Admin except `roles:manage` and `settings:manage`. The primary-company Manager seed selection includes `finance:read` and `finance:create`; Staff is not assigned Finance permissions. Permission outcomes must be enforced by backend middleware; frontend guards are UX only.

Every finance route must use `authenticate`, `requireActiveMembership`, `requireCompanyContext`, `rejectClientCompanyOverride`, route-level `requirePermission(...)`, and request validation. Permission denial should remain `403`; missing/cross-company resources should be tenant-safe `404`.

## 9. Tenant Isolation Requirements

- Derive `companyId` only from the verified authentication context; reject client `companyId`, `company_id`, and `x-company-id` overrides.
- Scope every income, expense, payment, sales, purchase, and party query by `company_id`.
- Validate every optional relation with both source ID and authenticated company; do not trust matching IDs alone.
- For sale/purchase payment views, ensure the payment, source order, and mirrored income/expense all belong to the same company.
- Use parameterized SQL and explicit DTOs; do not return internal fields or unfiltered cross-module rows.
- Enforce tenant scope on summary aggregates, filters, counts, pagination, and CSV responses alike.
- Add cross-company tests for linked payment, sale, purchase, supplier, income, and expense IDs.

## 10. Validation and Test Strategy

Run integration tests only against the existing guarded `bizflow_erp_test`; do not run against development data.

Backend coverage:

- RBAC success/denial for every mapped method.
- Authentication, inactive membership/company, and body/query/header company override rejection.
- Income/expense create, list, update, and soft archive; validation for positive amounts, decimal precision, dates, methods, categories, and statuses.
- Filtering, date boundaries, sorting, pagination, and summary/ledger reconciliation to source rows.
- Source-link validation: same-tenant IDs accepted, cross-tenant or missing IDs return safe errors.
- System-generated payment-linked entries cannot be silently edited/archived if that policy is approved.
- Audit entries are written in the same transaction; audit failure rolls back the financial mutation.
- Concurrent number allocation across manual finance and sales/purchase payment flows; unique indexes remain final guards.
- Company-switch/session reset and frontend route permission guards.
- Mobile/tablet/desktop views at 375px, 768px, and 1440px; production frontend build.
- Reconcile finance totals against existing dashboard totals for identical dates and status filters.

No tests or database validation commands were run for this planning-only task.

## 11. Risks and Mitigation

| Risk | Evidence / impact | Mitigation |
|---|---|---|
| Accounting semantics are ambiguous | The Phase 8 report says purchase payout classification still requires accounting sign-off; current P&L totals are received income less paid expenses, not double-entry/accrual accounting. | Approve operational cash-basis semantics or defer financial statements until a separate accounting design is approved. Label the model accurately. |
| Automatic and manual entries can diverge | Sales create income rows for receipts; purchase payments create payment and linked expense rows. Editing/deleting those rows directly can desynchronize order/payment history and dashboard totals. | Decide which rows are system-managed and protect them from direct Finance mutations; use source-module reversal workflows if needed. |
| Double counting | Payment rows coexist with mirrored income/expense rows. | Define a single summary source; do not sum `payments` plus their corresponding income/expense rows. |
| Unsupported ledger mock | `l3` depicts account codes, debit/credit postings, balances, and an audited double-entry journal, none represented by existing tables. | Implement only a clearly labeled unified transaction history or approve a separate accounting-schema phase. |
| Unsupported cash-balance KPIs | The schema has no cash/bank accounts or opening balances. | Omit/mark unavailable; do not infer a balance from partial receipt/disbursement records. |
| Due-date/overdue data gaps | Phase 8 identifies unsupported supplier payment due-date/overdue calculation without a verified due-date source. | Do not invent due dates or present payable aging as authoritative. |
| Category ambiguity | Existing `category` columns are text, with no category catalog. | Approve free-text categories or a bounded allowed list; a catalog table requires migration approval. |
| Cross-tenant optional references | Income/expense source FKs are not all composite tenant constraints. | Enforce tenant joins/locks in service/repository and test cross-company links. |
| Number generation race | Finance numbers share tables/number spaces with sales/purchase flows. Purchase payment generation locks the company; sale follow-up payment generation uses per-sale locks while number generation scans the shared tables, so collision behavior needs explicit concurrency verification. | Design compatible company-scoped serialization for all writers and test across modules; retain unique indexes and return a clear conflict rather than duplicate data. |
| Readiness plan sequencing drift | `IMPLEMENTATION_PLAN.md` placed user/settings work in Phase 2, but current `/users/*` and `/settings/*` remain placeholders. | Product owner should confirm Finance is still the next implementation phase rather than reopening that earlier backlog. |
| Seed/role differences | Permission assignment is present in seed SQL; role grants may differ by company. | Test live company-specific grants and do not assume a role name implies permissions. |

## 12. Dependencies and Implementation Sequence

### Completed dependencies confirmed in current code

- Authentication, active company membership, live company-scoped permissions, tenant context, and company-override rejection.
- Companies, users, roles, permissions, and `activity_logs`.
- Products/inventory, customers/sales, suppliers/purchases, and payment recording paths.
- Phase 8 payment replay protection and payment/expense number locking for purchase payments.
- Phase 9 HR completion and approval.
- Dashboard financial aggregates over `income` and `expenses`.

### Proposed sequence after scope approval

1. Approve Finance sequencing and accounting/source-entry policies.
2. Freeze endpoint contracts, finance statuses/categories, filters, and CSV ownership.
3. Implement tenant-scoped repository queries and validation.
4. Implement service-level source-link protection, summary/ledger semantics, safe number allocation, transactions, and audit.
5. Add guarded backend integration tests, including cross-module concurrency and dashboard reconciliation.
6. Implement frontend API/state/routes and mapped screens using real data only.
7. Verify RBAC, tenant isolation, UI responsiveness, full backend regression, production build, and migration validation.

Reports, user/role administration, and settings remain unimplemented placeholders or backlog work; they are not included in this Phase 10 proposal.

## 13. Acceptance Criteria

- The selected Finance scope is approved and documented before implementation.
- Finance screens replace placeholders and all values come from tenant-scoped APIs.
- Every Finance API enforces the existing finance permission matrix server-side.
- Income, expense, and payment-linked records are not double-counted.
- Source-linked rows cannot be altered in a way that breaks sales/purchase/payment reconciliation.
- Cross-company IDs cannot be read or linked through finance routes.
- Summary and transaction history reconcile with the approved accounting semantics and existing dashboard data for matching filters.
- All mutations and audit rows commit or roll back atomically.
- Amounts, dates, status, methods, categories, filters, and pagination are validated.
- Number generation remains unique under concurrent manual and source-module writes.
- Unsupported account balances, double-entry, payroll, attachment, and approval data are not fabricated.
- Phase 10 integration/RBAC/tenant tests, full backend regression suite, frontend production build, and migration validation pass on approved safe environments.
- No migration is introduced unless a separately approved schema gap proves necessary.

## 14. Unresolved Decisions Requiring Approval

1. **Phase ordering:** Confirm Finance is Phase 10 despite the older `IMPLEMENTATION_PLAN.md` Phase 2 commitment to user management/settings, which remain placeholders. The more recent HR plan and PRD/page-map sequence support Finance next, but the sequencing conflict should be accepted explicitly.
2. **Accounting model:** Confirm Phase 10 is operational income/expense tracking using current records (cash-received/cash-paid semantics), not double-entry general ledger, accrual accounting, or audited financial statements.
3. **System-generated entries:** Decide whether income/expense rows linked to sales, purchase payments, or payments are immutable from Finance and may only be corrected through their originating module.
4. **Manual income and category policy:** Confirm manual income recording is allowed and whether text categories are acceptable or a fixed allowed list is required. A category catalog would require separate schema approval.
5. **Summary KPIs:** Decide which supported overview figures replace the mock operating cash balance and account-based widgets. No opening-balance or bank-account source currently exists.
6. **Ledger CSV:** Decide whether the Stitch `l3` export button is deferred to Reports or should be part of Finance.
7. **Payment/expense classification and concurrency:** Obtain accounting sign-off on purchase payment classification and approve shared number-allocation behavior across finance, sales, and purchase writers.

## 15. Final Readiness Recommendation

**CONDITIONALLY READY - APPROVAL REQUIRED BEFORE IMPLEMENTATION.**

Finance Management is the best-supported next module based on the PRD sequence, Stitch page mapping, prior phase recommendation, and current implementation gap. The existing schema supports a constrained operational finance baseline without a new migration. However, the accounting-model and system-generated-entry decisions are material to correctness and must be approved first. This report authorizes no implementation. No source code, database, migration, seed, or deployment configuration was changed, and no Phase 11 work was started.
