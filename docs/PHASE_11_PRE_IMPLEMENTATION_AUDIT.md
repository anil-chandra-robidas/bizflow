# Phase 11 Pre-Implementation Audit

**Status:** Source inspection and implementation complete; this audit remains a migration/source-based schema review, not a live database catalog inspection.
**Database changes:** None.

## Inspected materials

- `docs/PRD.md`
- Phase 8 QA and remediation reports
- Phase 9 implementation, QA, and approval reports
- Phase 10 implementation progress, final implementation plan, decision/migration review, Migration 004 blocker matrix, and final readiness report
- Migrations 001–003, report/dashboard/finance code, relevant API routes, test database guard, and shared frontend components

Migration 004 remains uncreated and a documented NO-GO. Phase 11 reporting reads existing records only and does not depend on it.

## Report surface and authorization at audit time

- At audit time, `client/src/routes/AppRouter.jsx` sent `/reports/*` to a placeholder guarded by `reports:read`; Phase 11 replaced it with the six report routes described below.
- `server/src/routes/index.js` has no reports router. Existing dashboard routes are not report endpoints and use `dashboard:read`.
- `database/seeds/seed.sql` defines exactly `reports:read` and `reports:export`. The Admin seed grants both; Manager grants `reports:read`. Other assignments follow their seed rules.
- Existing middleware pattern: authentication, active membership, verified company context, rejection of client company overrides, and backend permission middleware.
- No report-specific API filters, export, or tests existed at audit time. Tests use Node's built-in test runner and require a disposable PostgreSQL database whose name ends `_test`.

## Verified schema and relationships

The following are from migrations 001–003; runtime catalog state has not been queried for this Phase 11 audit.

| Report domain | Tables and relevant columns | Verified source relationships and restrictions |
|---|---|---|
| Company | `companies(id, name, logo_url, currency_code, timezone, deleted_at)` | Tenant root; queries must use authenticated `req.companyId`, not a request value. |
| Sales | `sales(id, company_id, customer_id, invoice_number, sale_date, grand_total, paid_amount, payment_status, order_status, deleted_at)` | Customer and membership links are composite tenant FKs; canceled orders and soft-deleted orders can be identified. |
| Sales lines | `sale_items(company_id, sale_id, product_id, product_name, sku, quantity, unit_price, discount_amount, line_total)` | Joins use both IDs and `company_id`; product name/SKU are historical snapshots, while product references support current product summaries. |
| Purchases | `purchases(id, company_id, supplier_id, po_number, order_date, received_at, grand_total, paid_amount, payment_status, purchase_status, deleted_at)` | Supplier and membership links are composite tenant FKs. `expected_date` exists, but no report should infer overdue without an approved due-date rule. |
| Purchase lines | `purchase_items(company_id, purchase_id, product_id, product_name, sku, quantity, received_quantity, unit_cost, line_total)` | Joins use company and record IDs; line snapshots preserve historical labels. |
| Inventory balances | `products(id, company_id, category_id, sku, name, stock_quantity, min_stock_level, status, deleted_at)` | `stock_quantity` is the authoritative current balance; active/low-stock behavior is reflected in existing repository code. No verified inventory valuation policy is adopted. |
| Inventory movements | `inventory_transactions(id, company_id, product_id, transaction_type, quantity_change, quantity_before, quantity_after, reference_type, reference_id, created_at)` | Append-only ledger; quantities are signed and constrained. `created_at` is the supported movement date. |
| Customers | `customers(id, company_id, name, email, phone, status, created_at, deleted_at)` | Customer report aggregates tenant sales and uses sales rows for last purchase date. |
| Suppliers | `suppliers(id, company_id, company_name, status, deleted_at)` | Purchase report aggregates tenant purchases. |
| Payments | `payments(id, company_id, payment_type, sale_id, purchase_id, amount, payment_date, status, payment_method)` | Sale receipt, sale refund, and purchase payout are distinguished by `payment_type`; only completed receipts are received sale payments. The original FK links are not uniformly composite, so every payment join must explicitly constrain `payments.company_id` and the linked source row's company. |
| Income | `income(id, company_id, category, amount, income_date, payment_method, status, sale_id, payment_id, deleted_at)` | Valid received income is represented by income rows; sale payment income mirrors a payment and must not be added to payment totals again. |
| Expenses | `expenses(id, company_id, category, amount, expense_date, payment_method, status, supplier_id, payment_id, deleted_at)` | Valid paid expenses are represented by expense rows; purchase payment expenses mirror payment rows and must not be counted twice. |

### Existing calculations and data caveats

- Sales service records completed receipts in `payments` and a matching `income` row, then updates `sales.paid_amount`. No sale-refund service was found in the inspected service paths, although the schema permits `sale_refund`.
- Purchase service derives payment state from `purchases.paid_amount`; supplier payouts also create corresponding expenses. Purchase line quantities and current product balance are updated through the existing receiving workflow.
- Finance service and Phase 10 documentation define reports as operational income/expense activity, not formal profit/loss. A difference between received income and paid expenses may only be called recorded net movement.
- Existing dashboard responses calculate fields named `netProfit` and `profitMarginPct`; Phase 11 must not reuse or surface those fields.
- Current outstanding amounts use the current order `grand_total - paid_amount`; they are not historical receivable/payable aging.

## Metric-to-source mapping

| Report | Supported data and date column |
|---|---|
| Overview | Non-canceled active sales by `sale_date`; non-canceled active purchases by `order_date`; current product balances from active products; received income by `income_date`; paid expenses by `expense_date`. |
| Sales | Sales/order status and gross order amounts by `sale_date`; completed sale receipt/refund payments by `payment_date`; order balance from current `paid_amount`; customer aggregates through `sales.customer_id`; product summaries from `sale_items`. |
| Purchases | Active purchase orders by `order_date`; current paid amount/balance from `purchases`; supplier totals through `supplier_id`; product totals from `purchase_items`. |
| Inventory | Current balance and low/out-of-stock state from `products`; historical movement list, in/out amounts, and adjustments from `inventory_transactions.created_at`. |
| Customers | Active (not soft-deleted) customer list; order aggregates by `sales.sale_date`; completed sale receipts by `payments.payment_date`; current order balances from sales; last non-canceled purchase date from all available sales. |
| Finance | Active (not soft-deleted) `income` and `expenses`; received/pending and paid/pending status groups; categories, payment methods, and monthly activity by each entry's own date. |

## Implementation outcome

Implemented read-only report repositories/services/controllers/validators/routes with parameterized SQL, pagination, bounded CSV exports, and strict tenant conditions on report queries and joins. Report APIs use `reports:read`; CSV endpoints independently use `reports:export`. Six API-backed pages, filters/tables/charts, print styles, and guarded-database integration tests were added.

CSV exports use the same validated filters/calculation rules, a fixed maximum row count, correct quoting, and formula-prefix neutralization. Print uses browser printing only; no PDF export is claimed. No migration or dependency was added.

## Audit and verification limitations

- No Phase 11 query was run against a live database during this source audit. After implementation, backend integration and full-suite tests were run against a disposable isolated PostgreSQL 19 database created from migrations 001–003; the test cluster was removed afterward.
- Payment/source FK mismatches are possible at schema level because some legacy FKs are single-column. Report SQL explicitly constrains tenant IDs and source joins; this is not a schema-hardening change.
- Refund UI/workflow support was not found. The schema can represent completed sale refunds, so the sales report will expose them separately rather than netting them against received receipts or gross sales.
- Existing source records may have historical anomalies that cannot be inferred from schema/source inspection alone.
- Browser smoke verified page rendering at desktop/tablet/mobile widths, but not interactive filter changes, CSV-download clicks, or print output. See `docs/PHASE_11_TEST_REPORT.md`.
