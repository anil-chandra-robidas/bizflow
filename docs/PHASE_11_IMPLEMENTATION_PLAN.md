# Phase 11 Implementation Plan

**Status:** Implemented; this document records the executed scope and approach.
**Architecture:** Express + native parameterized PostgreSQL SQL + React/Redux Toolkit/Recharts.

## Scope and boundaries

Implement six tenant-scoped, read-only report views and five bounded CSV export endpoints (sales, purchases, inventory, customers, finance). Report APIs require `reports:read`; export endpoints independently require `reports:export`. Keep Migration 004 and all existing migrations unchanged. No ORM, dependency, accounting ledger, valuation method, or database write is in scope.

## Backend

Added:

- `server/src/repositories/reports.repository.js`
- `server/src/services/reports.service.js`
- `server/src/controllers/reports.controller.js`
- `server/src/validators/reports.validator.js`
- `server/src/routes/reports.routes.js`

Mounted `/api/reports` from the existing route index. The implementation uses date/filter validation, allow-listed filter values and bound SQL parameters, caps `limit` at 100, pages detailed data server-side, and caps CSV export rows. Queries include company scope in source-table predicates and tenant-safe joins, including legacy payment-to-source joins.

Report contracts:

- Overview: period totals for sales, purchases, received income, and paid expenses plus current product quantity and low-stock count.
- Sales: gross order totals, completed receipt totals, refunds shown separately, current open order balance, trend, customer/product summaries, and paginated orders.
- Purchases: order totals, stored paid totals, current balance, supplier/product summaries, trend, and paginated orders.
- Inventory: current product-balance summary and low/out-of-stock sets; date-bounded signed movement totals, adjustment summary, and paginated movement rows.
- Customers: date-filtered gross order totals, completed sale receipts, current balances, and all-time last purchase date.
- Finance: separate received, pending, paid, and pending-expense totals; categories, monthly series, payment method summaries, and paginated income/expense rows.

Join income/expense to payments only when they are the canonical sources for any explicit relationship detail; never sum both representations together. Use payments in sales/customer and purchase-specific reports for payment-specific totals; use income/expense rows in Finance reports.

## Frontend

Added the feature-based Reports API/store and six pages under `client/src/features/reports/`. Replaced the placeholder `/reports/*` route with page routes guarded by `reports:read`. The implementation reuses `PageHeader`, `StatCard`, `DateRangeFilter`, `DataTable`, `Pagination`, `AlertBanner`, and Recharts.

Each detail page offers an effective date range, relevant status/search/entity filters, server pagination, report timestamp, CSV export gated by `reports:export`, and browser print. Charts and tables render API responses. Print CSS isolates report content, hides application chrome/actions, and keeps table rows/page typography readable.

## Test evidence and remaining coverage gaps

Focused backend integration coverage was added for report aggregates, filters/date validation/pagination, empty data, permissions, tenant isolation, payment-vs-mirror non-duplication, pending/received and pending/paid classification, and CSV exports/formula injection. Frontend helper tests cover query serialization and API-derived chart data. No React component test runner is configured.

The complete backend suite and client production build were run. The backend used an isolated disposable PostgreSQL 19 database ending in `_test`; migrations 001–003 were unchanged. Headless browser route/responsive smoke covered six routes at three widths. Interactive filter/pagination changes, CSV download clicks, print output, and a query-plan/load benchmark remain NOT RUN. Exact results are in `docs/PHASE_11_TEST_REPORT.md`.

## Exclusions and limitations

- No formal profit/loss, profit margin, balance sheet, cash/bank balance, aging, tax, payroll, or general ledger metrics.
- No historical as-of outstanding balance or overdue derivation.
- No inventory valuation.
- No PDF generation.
- No schema changes and no Migration 004.
- Reports disclose current outstanding balances, not historical aging.
- Completed refunds, if present, remain a separate sales metric; they do not reduce the gross-sales number or get added to receipts.
