# BizFlow ERP - Phase 10 Final Implementation Plan

**Status:** Planning only; implementation requires explicit approval  
**Proposed module:** Finance Management - operational income, expense, and payment-linked transaction history  
**Schema baseline reviewed:** `database/schema.sql`, migrations `001`-`003`  
**Decision review:** See [PHASE_10_DECISION_AND_MIGRATION_REVIEW.md](PHASE_10_DECISION_AND_MIGRATION_REVIEW.md) for the resolutions and approval gates referenced in Section 17.  
**No source, schema, migration, seed, database, or deployment changes were made for this plan.**

## 1. Executive Summary and Architecture Decisions

The recommended Phase 10 is a tenant-scoped operational Finance module built on the existing `income`, `expenses`, `payments`, `sales`, `purchases`, and `activity_logs` tables. Its purpose is to record, browse, and summarize the financial entries the application already captures. It is not a double-entry accounting system.

The plan makes these baseline decisions:

| Topic | Phase 10 decision |
|---|---|
| Accounting | Show recorded income and expense activity, not formal profit, a balanced ledger, or audited financial statements. |
| Sales receipts | Sales is the sole writer of sale-linked receipts and their income rows. Finance reads the income row once; it does not create or separately sum another income row from the matching payment. |
| Purchase payouts | Purchases is the sole writer of supplier payments and their linked expense rows. Finance reads the expense row once; it does not create or separately sum another expense row from the matching payment. |
| Categories | Keep the current text columns. A category is entered inline with an entry and the available options are derived only from that company's existing entries. No category table or global catalog is introduced. |
| Phase ordering | Finance follows HR and precedes Reports. Remaining User Management and Settings work does not block Finance; schedule it after Finance/Reports as a separate administrative scope. |
| Number allocation | Serialize number allocation per company by locking the company row before number-generating writes, then calculate the next annual number and insert within the same transaction. |
| Cash/bank accounts | Excluded. A payment method is not a bank or cash account; no balance or opening-balance claim is displayed. |
| Reporting | Support dated income/expense registers, category totals, monthly recorded activity, and source-module reports whose underlying tables exist. Do not call these formal P&L, cash balance, or accounts-payable aging. |

Two matters remain approval gates: whether the product accepts the operational reporting limits in place of a formal P&L, and whether Phase 10 must add database-backed idempotency for sales-payment retries. The current sale-payment endpoint can create a second payment and income row if a committed request is retried with a new request; there is no request identity in the current schema to distinguish a retry from a legitimate second payment.

## 2. Confirmed Scope and Exclusions

### In scope

- Finance overview with supported income, expense, and current open-order balance indicators.
- Expense and income registers with search, filters, pagination, and create/update/soft-archive for manual entries only.
- Unified, read-only transaction history over `income` and `expenses`.
- Payment and source-document context on linked rows, without treating `payments` as a second income/expense ledger.
- Tenant-scoped categories derived from the existing text fields.
- Atomic entry mutation and audit logging.
- Existing Finance permissions enforced by backend routes.
- Responsive pages based on Stitch `l1`, `l2`, and `l3`.

### Out of scope

- Chart of accounts, double-entry journals, debits/credits, account balances, opening balances, cash/bank accounts, or reconciliation.
- Payroll, reimbursement, expense receipt attachments, approval workflows, or new expense statuses.
- Accounts-payable bills, supplier due-date/overdue calculations, accrual accounting, or historical aging snapshots.
- Sales or supplier payment creation in Finance. Those remain in the Sales and Purchases modules.
- Editing or archiving system-generated sale receipts or supplier-payment expenses.
- Report Hub and CSV export. The `l3` CSV affordance is deferred to Reports and must not imply a supported Finance export endpoint.
- New global or tenant category-management screens.

## 3. Stitch-to-Route Mapping

| Stitch screen | React route | Page | Data/API | Required adaptation |
|---|---|---|---|---|
| `l1._bizflow_finance_overview` | `/finance` | Finance overview | `GET /api/finance/summary`, `GET /api/finance/transactions` | Replace mock cash balance and profit margin with supported recorded-income/expense metrics. Open sales/purchase balances, if shown, are current order-balance snapshots, not account balances or aging. |
| `l2._bizflow_expense_tracking` | `/finance/expenses` | Expense register | `GET/POST /api/finance/expenses`, `PUT/DELETE /api/finance/expenses/:id`, `GET /api/finance/categories?type=expense` | Keep the Record Expense form and supported category/vendor/date/method/amount/status fields. Omit approval and receipt-missing states not represented by the schema. |
| `l3._bizflow_general_ledger` | `/finance/ledger` | Operational transaction history | `GET /api/finance/transactions`, `GET/POST /api/finance/income`, `PUT/DELETE /api/finance/income/:id`, `GET /api/finance/categories?type=income` | Replace account/debit/credit/balance columns with entry number, date, category, memo/source, direction, amount, status, and source reference. The screen may launch manual income entry. Remove/defer Export Ledger CSV to the Reports module. |

The design exports contain sample balances, payroll, account codes, journal rows, and receipt/approval states. These are illustrative only and must not be presented as company data.

## 4. Database and Field Mapping

No schema change is required for the baseline Finance registers and summaries. Existing migrations are:

- `001_initial_schema.sql`: core tables, including `payments`, `expenses`, `income`, and `activity_logs`.
- `002_purchase_receipt_events.sql`: idempotent goods-receipt events.
- `003_purchase_payment_events.sql`: idempotent supplier-payment events and the company-scoped expense identity constraint.

`002` and `003` do not add a Finance category catalog, cash accounts, or double-entry structures.

### Finance entries

| API field | Existing column | Rule |
|---|---|---|
| `id` | `income.id` / `expenses.id` | Database identity; serialized as a stable entry ID. |
| `number` | `income.income_number` / `expenses.expense_number` | Server-generated `INC-YYYY-NNNN` / `EXP-YYYY-NNNN`; never accepted from clients. |
| `category` | `category` (`VARCHAR(80)`) | Trimmed, non-empty text; per-company options are derived from active rows of the corresponding entry type. |
| `title` | `title` (`VARCHAR(200)`) | Required, trimmed description. |
| `sourceName` | `income.source_name` | Optional manual income source name. |
| `vendorName` | `expenses.vendor_name` | Optional manual expense vendor label. |
| `amount` | `amount NUMERIC(14,2)` | Positive, at most two decimal places; server/database validated. |
| `date` | `income.income_date` / `expenses.expense_date` | Valid ISO calendar date; reports use this entry date. |
| `paymentMethod` | `payment_method` | Existing enum: `cash`, `card`, `bank_transfer`, `check`, `online`. It is descriptive, not an account identifier. |
| `referenceNumber` | `reference_number` | Optional text, max 120 characters. |
| `status` | `income.status` / `expenses.status` | Income: `pending`, `received`, `cancelled`; expense: `pending`, `paid`, `cancelled`. Do not add statuses. |
| `notes` | `notes` | Optional text. |
| `recordedBy` | `recorded_by` | Derived from authenticated user/membership; never trusted from the body. |
| tenant/deletion timestamps | `company_id`, `created_at`, `updated_at`, `deleted_at` | Tenant from auth context; soft archive through `deleted_at`. |

### Source and audit context

- `payments`: `payment_type`, `payment_number`, `sale_id` or `purchase_id`, amount, method, date, status, and recorder. Payment rows may be displayed as context for their linked income/expense row, but are not another ledger entry.
- `sales` / `purchases`: source invoice/PO and current paid/outstanding amounts. Do not infer due/overdue balances from `purchases.expected_date`.
- `income.sale_id`, `income.payment_id`, `expenses.supplier_id`, and `expenses.payment_id` exist but several are simple foreign keys, not composite tenant foreign keys. Finance must not accept these IDs on manual write APIs.
- `activity_logs`: write the actor, company, action, entity type/ID, description, old/new values, IP, and user-agent in the same transaction as each Finance mutation.

`income.payment_id` and `expenses.payment_id` do not have a unique constraint in the reviewed initial schema. Application source-flow invariants and endpoint restrictions are therefore important; a database constraint would require a separately approved migration.

## 5. Backend API Specifications

All endpoints are mounted under `/api/finance`. Responses use the established `{ success, data, ... }` envelope and explicit DTOs. Lists use the established pagination contract (`page`, `limit`, `total`, `totalPages`).

| Method and path | Purpose | Permission |
|---|---|---|
| `GET /summary` | Date-filtered received-income/paid-expense totals, pending amounts, monthly series, and current open sales/purchase balances | `finance:read` |
| `GET /transactions` | Paginated `UNION ALL` history of income and expense rows, with direction/type and same-company source context | `finance:read` |
| `GET /categories?type=income\|expense` | Distinct active category labels from that company's selected entry table; marks source-managed categories as unavailable for manual entry | `finance:read` |
| `GET /income` | Paginated/filterable income register | `finance:read` |
| `POST /income` | Create a standalone manual income entry | `finance:create` |
| `PUT /income/:id` | Update a standalone manual income entry only | `finance:update` |
| `DELETE /income/:id` | Soft-archive a standalone manual income entry only | `finance:delete` |
| `GET /expenses` | Paginated/filterable expense register | `finance:read` |
| `POST /expenses` | Create a standalone manual expense entry | `finance:create` |
| `PUT /expenses/:id` | Update a standalone manual expense entry only | `finance:update` |
| `DELETE /expenses/:id` | Soft-archive a standalone manual expense entry only | `finance:delete` |

### Query and body contracts

- `summary`: optional validated `startDate`/`endDate`; reject invalid dates and reversed ranges. Entry totals/trends use `income_date` and `expense_date`. Open balances are current snapshots and are not rewritten as historical balances for the selected range.
- Lists/history: validated `page`, `limit` (bounded to 100), `search`, `category`, `status`, `startDate`, `endDate`, `sortBy`, and `sortOrder`. Sort columns must come from a fixed allowlist.
- Income body: `category`, `title`, optional `sourceName`, `amount`, `incomeDate`, `paymentMethod`, optional `referenceNumber`, `status`, and `notes`.
- Expense body: `category`, `title`, optional `vendorName`, `amount`, `expenseDate`, `paymentMethod`, optional `referenceNumber`, `status`, and `notes`.
- Normalize category input by trimming and collapsing whitespace; compare case-insensitively within the company's matching entry table and reuse the existing canonical spelling when present. New manual categories are created only by recording an entry. Category DTOs include `{ category, manualAllowed }`; reserve `Sales Revenue` and `Inventory Purchase` for their source flows.
- Create/update requests reject source/tenant/identity fields including `companyId`, `saleId`, `purchaseId`, `paymentId`, `supplierId`, `recordedBy`, and caller-supplied number/ID fields. Unknown fields should be rejected rather than silently used or ignored.
- `PUT`/`DELETE` on a row with a non-null source link returns a conflict and leaves the source row unchanged. Manual rows do not gain source links through Finance.
- Return decimal amounts in the established API money representation and currency from the authenticated company's `companies.currency_code`.

## 6. RBAC

Use the existing permission catalog without changing permissions or seeds:

| Permission | Actions |
|---|---|
| `finance:read` | Summary, categories, income/expense registers, and transaction history |
| `finance:create` | Create standalone manual income and expense entries |
| `finance:update` | Update standalone manual income and expense entries |
| `finance:delete` | Soft-archive standalone manual income and expense entries |

`database/seeds/seed.sql` grants all four permissions to Super Admin; Admin receives all seeded permissions except role/settings management. One Manager seed includes Finance read/create, while another Manager seed does not; Staff is not assigned the Finance permissions. These are seed examples, not runtime guarantees. Resolve permissions from the active company membership on every request.

Each route uses authentication, active membership, verified company context, company-override rejection, route-level permission middleware, and request validation. Permission denial is `403`; missing or cross-company entry IDs return tenant-safe `404`.

## 7. Tenant Isolation and Data Exposure

- `companyId` comes only from verified request auth context. Reject body/query/header company overrides.
- Scope every income, expense, payment, sales, purchase, category, count, aggregate, and pagination query by that company.
- Use parameterized SQL and explicit DTO mapping; never serialize database rows directly.
- For linked source details, join using both the source ID and the authenticated `company_id`. A mismatched or cross-company source must not disclose its data.
- Manual Finance APIs do not create relationships to sales, purchases, suppliers, or payments. `vendorName`/`sourceName` are descriptive snapshots, not foreign keys.
- Categories are derived within the authenticated company's active income or expense rows; no global category query or cross-company category cache is allowed.
- Clear Finance Redux state, filters, selected rows, and cached category values on company switch, logout, and forced session clear.
- Audit rows use the authenticated user and company; audit failure rolls back the financial mutation.

## 8. Transaction and Number Allocation Strategy

All Finance create/update/archive operations use the existing `withTransaction` helper and native parameterized `pg` SQL. Mutations and their `activity_logs` rows commit or roll back together.

### Reference numbers

Use one shared allocator for each number domain (`INC`, `EXP`, and `PAY`) and require every writer in Sales, Purchases, and Finance that uses that domain to follow the same rule:

1. Begin transaction.
2. Lock the tenant row with `SELECT id FROM companies WHERE id = $1 FOR UPDATE` before acquiring sale, purchase, or entry row locks.
3. Calculate the next UTC-year sequence from the matching company's existing table rows while that lock is held.
4. Insert the source/payment/ledger row(s) in the same transaction.
5. Commit. Let the existing company-scoped unique indexes remain the final guard; map unexpected unique violations to a safe conflict and surface the error.

Income and expense sequences are separate (`INC-YYYY-NNNN` and `EXP-YYYY-NNNN`). Payment references use their existing `PAY-YYYY-NNNN` domain. Include soft-deleted rows in the maximum calculation so archived references are not reused. The company-row lock serializes number-allocating writes for that company; this is the simplest existing-schema strategy and can be replaced only if measured contention justifies an approved counter-table/sequence design.

The current purchase-payment service already locks the company row before its number queries. The current sale follow-up payment path locks a sale row and calls unlocked `MAX + 1` payment/income generators; Phase 10 integration must bring that path into the shared locking convention. Apply a consistent lock order across all number-generating flows to avoid deadlocks.

## 9. Duplicate Prevention and Source Ownership

### Sales-linked income

- Current Sales behavior is to write a `payments` row and a matching `income` row in the same transaction when a sale receives money. The income row is linked by `sale_id` and `payment_id`, uses `Sales Revenue`, and records the payment amount.
- Finance transaction history and summaries use `income` as the income-side ledger source. They must not also union/sum the matching `payments` row as income.
- Finance create requests cannot include sale/payment IDs. Reserve `Sales Revenue` as a source-managed category; manual income is for non-sale receipts only.
- Rows with `sale_id` or `payment_id` are source-managed and cannot be changed or archived through Finance. Corrections belong to an approved Sales reversal workflow.
- Do not add one synthetic income row per sale on top of its existing payment-linked income rows. Multiple actual sale payments may correctly have multiple income rows.

### Purchase-linked expenses

- Current Purchases behavior is to write a purchase-payout `payments` row and one linked paid `expenses` row in the same transaction. The expense carries supplier/payment links and category `Inventory Purchase`.
- Phase 8 migration `003_purchase_payment_events.sql` and the purchase payment service retain a request key and response, so exact payment retries return the original result rather than creating another payment/expense pair.
- Finance uses the expense row as the expense-side ledger source; it must not also sum the linked `payments` row as an expense.
- Finance create requests cannot include purchase/payment/supplier IDs. Reserve `Inventory Purchase` as a source-managed category; manual expenses are for non-purchase outflows only.
- Rows with `payment_id` or `supplier_id` are source-managed and cannot be changed or archived through Finance. Corrections belong to an approved Purchases reversal workflow.

### Remaining retry limitation

`POST /api/sales/:id/payments` currently has no `Idempotency-Key` or durable replay event. It locks and updates the sale, but a repeated request can create another payment and matching income row if the sale still has an outstanding balance. Finance can prevent double-counting between `payments` and `income`, and prevent Finance from creating linked source entries, but it cannot distinguish a legitimate second receipt from a retried Sales request without a durable request identity. Exact retry safety requires a separately approved sales-payment idempotency design and likely a new event-table migration; no such migration is created by this planning task.

The proposed manual Finance `POST` endpoints also have no durable request-key storage in the existing schema. The baseline prevents linking a manual entry to a source payment, but it does not guarantee replay-safe manual creation after a timeout. If exactly-once POST behavior is an acceptance requirement, approve a Finance write-event migration as well; UI submit disabling alone is not a replay guarantee.

## 10. Accounting Limitations

The available model is an operational register:

- Income is an `income` row, often created when a customer payment is received.
- Expenses include manual operating outflows and purchase-payment rows currently categorized `Inventory Purchase`.
- Entries have a date, amount, status, category, and optional payment method, but no debit/credit legs or account assignment.
- `payments` records payment method and amount, but there are no cash/bank accounts, opening balances, transfers, or account-level running balances.
- The purchase-payment expense classification is a compatibility mapping from the existing source flow/seed, not confirmation that the payout is a recognized P&L expense rather than inventory capitalization or an accounts-payable settlement.
- `sale_refund` is represented in `payments`; it is not a negative `income` amount or a balancing journal. A net-income calculation cannot safely treat it as a normal positive receipt.

The UI may show “Received income,” “Paid expenses,” and “Recorded net movement” (received income minus paid expense rows) with explanatory labels. It must not label that difference “profit” or show net-profit margin. Supplier/order balances may be shown as current outstanding order amounts only, not AP aging or due bills. If formal P&L is required, stop and approve an accounting design and the schema work it entails before implementation.

## 11. Reports Supported by Existing Tables

### Supported as operational reports

| Report | Existing source | Supported measures |
|---|---|---|
| Income register / income by category | `income` | Count and amount by `income_date`, category, status, and payment method; distinguish pending from received. |
| Expense register / expense by category | `expenses` | Count and amount by `expense_date`, category, status, and payment method; distinguish pending from paid. |
| Monthly recorded activity | `income`, `expenses` | Received-income total, paid-expense total, and recorded net movement by entry month; not formal profit. |
| Payment register | `payments` | Payment count/amount by `payment_type`, date, method, status, and source ID; keep separate from mirrored income/expense totals. |
| Sales activity/performance | `sales`, `sale_items`, `payments`, `customers`, `products` | Sales totals, order counts/statuses, paid/outstanding balance, customer/product activity. Report gross sales separately from received income and refunds. |
| Purchase activity | `purchases`, `purchase_items`, `payments`, `suppliers`, `products` | PO totals/status, received quantities, paid/outstanding balances, supplier/product activity. Do not infer due/overdue amounts. |
| Inventory movement/stock | `products`, `inventory_transactions` | Current stock, movement quantities/types, product/category filters. |
| Customer activity/balance | `customers`, `sales`, `payments` | Purchase history and current order balances; not accrual aging. |

The Phase 10 Finance pages implement the income/expense register and a monthly operational summary. The later Reports module may provide date-filtered report views and CSV using the existing `reports:read` / `reports:export` permissions. The `l3` CSV button is deferred there.

### Not supported as a truthful report

- Formal profit-and-loss, audited net profit/margin, balance sheet, general ledger, cash position, bank reconciliation, accounts-payable aging, accounts-receivable aging snapshots, payroll, tax liability, or inventory capitalization.
- Historical open balances “as of” an earlier date cannot be reconstructed from current mutable order balances alone.
- Do not combine payment rows with their mirrored income/expense rows in totals.

## 12. Frontend Implementation and Responsive UX

Proposed module files follow the current feature layout:

- `client/src/features/finance/services/financeApi.js`
- `client/src/features/finance/store/financeSlice.js`
- `client/src/features/finance/pages/FinanceOverviewPage.jsx`
- `client/src/features/finance/pages/ExpenseTrackingPage.jsx`
- `client/src/features/finance/pages/GeneralLedgerPage.jsx`

Replace the `/finance/*` placeholder in `client/src/routes/AppRouter.jsx`; use existing `ProtectedRoute` guards and shared components (`PageHeader`, `StatCard`, `DataTable`, `FilterBar`, `Pagination`, `Modal`, `ConfirmDialog`, `LoadingSpinner`, `EmptyState`, and `AlertBanner`). Offer manual entry forms only to users with `finance:create`; show edit/archive controls only for unlinked manual rows and users with the corresponding permission. Clearly identify linked Sales/Purchases entries as source-managed.

At 1440px, use the Stitch card/table composition. At 768px, collapse KPI cards and filters without clipping actions. At 375px, use stacked KPI cards and entry cards or a deliberate accessible table transformation; no essential values/actions may require horizontal page scrolling. All pages need loading, error/retry, empty, validation, and permission states; keep date and filter state predictable and clear company-specific data on tenant changes.

## 13. Validation and Test Plan

Use the existing guarded `bizflow_erp_test` for any later implementation tests; do not use development data.

### Backend

- RBAC allow/deny for every method, including read/create/update/delete separation.
- Authentication, inactive membership/company, and body/query/header tenant override rejection.
- Cross-company income/expense IDs and linked source references return safe `404`; no cross-tenant fields in DTOs, categories, totals, counts, or pagination.
- Create/list/update/archive manual income and expense rows; verify source-linked rows cannot be changed or archived.
- Validate amount precision/range, required text, category length, date boundaries, methods, statuses, unknown fields, filters, sorting, and pagination.
- Verify categories are derived only from the current company and type; case/whitespace handling is consistent.
- Verify sale payment produces one displayed income entry and is not added again from `payments`.
- Verify purchase payment replay returns the same payment/expense result and transaction history counts the expense once.
- Test repeated Sales payment submission explicitly; preserve the current limitation unless the separate idempotency decision/migration is approved.
- Concurrent manual/source number allocation for `INC`, `EXP`, and `PAY`; verify company-row serialization and unique indexes prevent duplicate active references.
- Audit create/update/archive rows are written atomically; injected audit failure rolls back the entry mutation.
- Reconcile summary totals to filtered income/expense rows; ensure pending/cancelled/archived records are treated according to the agreed summary definitions.
- Confirm order-balance snapshot labels and that no due/overdue or profit claims are generated.

### Frontend and regression

- Permission guards, form validation, source-managed row affordances, company-switch/logout reset, and date/filter behavior.
- Responsive checks at 375px, 768px, and 1440px, including no clipped data or page-level horizontal overflow.
- Finance interaction/build checks, complete backend regression suite, frontend production build, migration validation (read-only/no apply), and existing tenant-isolation/RBAC integration tests.
- No migration is part of the baseline. If an event-table migration is separately approved, validate it through the existing migration validator and guarded test database before any approved application.

## 14. Risks and Mitigations

| Risk | Mitigation / gate |
|---|---|
| Users interpret recorded net movement as accounting profit | Label measures precisely; no profit, margin, debit/credit, or balance-sheet terminology. Obtain product/accounting approval. |
| Purchase payout is classified as an expense | Keep `Inventory Purchase` as an operational compatibility category only; do not assert capitalization/AP/P&L treatment. |
| Sales payment retry can add another payment and income row | Expose no Sales receipt creation in Finance; document the current Sales endpoint limitation. Approve an idempotency event design/migration if exactly-once retry behavior is required. |
| Manual Finance POST retry can create another standalone entry | Do not claim exactly-once behavior from UI state. Approve a durable Finance write-event migration if retries must replay the original response. |
| Manual entry can be used to re-enter an already recorded real-world receipt/outflow | Exclude source fields and reserved source categories, clarify the form's intended use, and direct sale/purchase payments to their source modules. Semantic duplicates without a source key cannot be reliably detected from existing columns. |
| No unique source-payment constraint on income/expenses | Keep all source writes transactional and source-owned; do not expose source-link writes in Finance. Consider approved composite/unique constraints only if requirements demand database-enforced linkage. |
| Number allocation serializes all number-producing writes for a company | Accept this simple concurrency-safe baseline; profile under realistic load before replacing it with a counter/sequence schema. |
| Category text has no catalog integrity | Normalize and validate on write, derive category values within company/type, reserve source-managed labels, and avoid implying category administration. |
| Mock screens contain unsupported facts | Remove or relabel cash balance, profit margin, account/journal, payroll, approval, and receipt claims. |
| Older roadmap puts User Management/Settings in Phase 2 | Finance does not depend on these unimplemented screens; acknowledge sequencing adjustment and keep Admin work as a later separate scope. |

## 15. Dependencies and Implementation Sequence

1. Approve the operational accounting boundary and the Sales retry/idempotency decision.
2. Freeze the Finance API, manual-entry policy, category normalization, status filters, and supported summary/report labels.
3. Implement tenant-scoped repository queries and DTOs; add the route with existing auth/tenant/RBAC middleware.
4. Implement validation, manual-only entry services, company-locked number allocation, source-row immutability, and atomic activity logs.
5. Add guarded backend integration tests for tenant isolation, RBAC, duplicate handling, numbering, and reporting semantics.
6. Implement Finance pages, company-scoped client state, responsive interaction states, and route replacement.
7. Run the stated Finance, regression, build, and migration-validation checks after implementation approval.

Authentication, company membership/context, permission loading, the Finance permission catalog, Sales/Purchases, and audit infrastructure already exist. User/role administration and Settings screens/routes remain placeholders; they are not prerequisites for Finance because Finance permissions, company currency/tax settings, and tenant context are already available. The old `IMPLEMENTATION_PLAN.md` Phase 2 ordering conflicts with the later PRD/page-map sequence; this plan recommends completing Finance and then Reports before resuming the remaining User Management/Settings UI/API backlog.

## 16. Acceptance Criteria

- All three Stitch routes are implemented with truthful operational labels and no fabricated account data.
- Every Finance endpoint uses active company context, server-side RBAC, validation, parameterized SQL, and explicit DTOs.
- Finance cannot create or mutate payment-linked Sales/Purchases entries; each source payment is represented once in Finance totals/history.
- Manual Finance writes and audit rows are atomic; source-managed entries are immutable through Finance.
- Income/expense categories remain per-company text values; no category migration or global catalog is added.
- Concurrent `INC`, `EXP`, and `PAY` allocations cannot produce duplicate company references.
- Summary and reports follow the definitions in Section 11 and never claim unsupported P&L, cash/bank balances, or aging.
- The Finance UI is usable at 375px, 768px, and 1440px and clears tenant-specific data on company changes.
- Finance-specific tests, full backend regression, production frontend build, and migration validation pass in approved safe environments.
- Any newly approved event-table migration is separately reviewed and authorized; this plan creates or applies none.

## 17. Unresolved Decisions and Final Readiness

1. **Accounting/product approval:** Confirm that “operational income/expense activity” and “recorded net movement” are acceptable, and that formal P&L/profit margin is deferred despite the broader PRD wording.
2. **Sales payment retries:** Decide whether exact retry safety for `POST /api/sales/:id/payments` is required before Finance release. If yes, approve a durable sales-payment event design and its migration; current code/schema cannot guarantee it. This is separate from Finance preventing its own duplicate linked entries.
3. **Manual POST retries:** Decide whether standalone Finance create requests require durable replay protection. If yes, approve the required Finance write-event schema; UI submit disabling is insufficient.
4. **Manual duplicate semantics:** Confirm the source-module-only rule for sales receipts and purchase payouts; manual income/expense forms cannot infer that an unlinked user-entered amount duplicates a real-world source transaction.
5. **Sequencing:** Accept Finance before Reports and defer unfinished User Management/Settings to a later administrative scope, resolving the older Phase 2 roadmap discrepancy.

**Final recommendation: CONDITIONALLY READY FOR IMPLEMENTATION PLANNING; NOT AUTHORIZED TO START.** The baseline module fits the existing schema without a migration, but production readiness depends on approval of the operational accounting limits and the Sales payment retry decision. No code, schema, migration, database, seed, or deployment changes were made, and Phase 11 was not started.
