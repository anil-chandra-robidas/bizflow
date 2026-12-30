# Phase 11 Report Metric Dictionary

All metrics are scoped to the authenticated `company_id`. Joins between business records include company equality; payment joins also explicitly match `payments.company_id` to the linked source record because legacy payment foreign keys are not uniformly composite. Monetary amounts use stored numeric amounts and are rounded to two decimal places in API responses. No report claims formal accounting statements.

## Overview

| Metric | Business meaning and calculation | Source, date, and inclusion | Limitations |
|---|---|---|---|
| Sales order count | Count of non-cancelled sales orders. | `sales`; `sale_date`; active (not soft-deleted) orders; cancelled excluded. | Counts orders, not line items or receipts. |
| Gross sales | Sum of `sales.grand_total` for non-cancelled orders. | `sales`; `sale_date`; active, non-cancelled orders. | Gross order amount is not received revenue; refunds do not reduce it. |
| Purchase order count / purchase amount | Count and sum of `purchases.grand_total`. | `purchases`; `order_date`; active, non-cancelled purchases. | Amount is purchase-order value, not cash paid. |
| Current inventory quantity | Sum of `products.stock_quantity`. | Active, non-deleted `products`; current value, independent of selected date range. | Quantity only; no valuation. |
| Low-stock product count | Count of active products with `stock_quantity <= min_stock_level`. | `products`; current values; includes zero-stock products. | The Inventory report separates zero-stock from positive low-stock products. |
| Received income | Sum of `income.amount` with status `received`. | `income`; `income_date`; active entries. | Income rows are the canonical Finance source; mirrored payments are not added. |
| Paid expenses | Sum of `expenses.amount` with status `paid`. | `expenses`; `expense_date`; active entries. | Expense rows are the canonical Finance source; mirrored payments are not added. |

## Sales

| Metric | Business meaning and calculation | Source, date, and inclusion | Limitations |
|---|---|---|---|
| Gross sales | Sum of `sales.grand_total`; cancelled orders excluded. | `sales.sale_date`; active orders, with report filters applied. | Not receipts or net sales. |
| Received payments | Sum of completed `payments.amount` with `payment_type='sale_receipt'`. | `payments.payment_date`; tenant-matched active sale; cancelled sales excluded. | Separate from mirrored Finance income. |
| Refunds | Sum of completed `sale_refund` payment rows. | `payments.payment_date`; tenant-matched active sale. | Displayed separately, not subtracted from gross sales; no refund workflow was found in the inspected source paths. |
| Current outstanding | Sum of `GREATEST(grand_total - paid_amount, 0)` for non-cancelled selected orders. | Current stored `sales` values; order selection uses `sale_date`. | Current order balance, not historical receivable aging; stored `paid_amount` may differ from independently aggregated payment events in legacy data. |
| Sales by customer/product | Order totals by customer and sale-line quantities/line totals by product. | `sales`, `customers`, `sale_items`, `products`; sale date and non-cancelled order inclusion. | Product labels prefer the current product name/SKU when available, otherwise the historical line snapshot. Top lists are limited to 10. |

## Purchases

| Metric | Business meaning and calculation | Source, date, and inclusion | Limitations |
|---|---|---|---|
| Purchase amount | Sum of `purchases.grand_total`, excluding cancelled orders. | `purchases.order_date`. | Purchase-order amount, not expense total. |
| Current paid amount | Sum of stored `purchases.paid_amount` for selected non-cancelled orders. | Current `purchases` values; order date selects records. | Not a historical balance. |
| Current outstanding | Sum of `GREATEST(grand_total - paid_amount, 0)`. | Current stored purchase values. | Not historical payable aging; no overdue amount is inferred. |
| Supplier/product totals | Purchase-order totals by supplier and line quantity/line total by product. | `purchases`, `suppliers`, `purchase_items`, `products`; `order_date`; cancelled orders excluded from monetary totals. | Top lists are limited to 10; product labels use current product data where available, else line snapshots. |

## Inventory

| Metric | Business meaning and calculation | Source, date, and inclusion | Limitations |
|---|---|---|---|
| Current quantity | Sum of selected active product `stock_quantity`. | `products`; current balance, not date-bounded. | Existing product balance is authoritative; report does not reconstruct or mutate stock. |
| Low-stock products | Active products with quantity greater than zero and at or below minimum stock. | `products`; current values. | Zero quantity is reported separately. Each list is limited to 100. |
| Out-of-stock products | Active products with quantity equal to zero. | `products`; current values. | Negative stock, if legacy data contains it, is not categorized as zero-stock. |
| Stock-in / stock-out quantity | Sum of positive movement quantities and absolute values of negative movement quantities, respectively. | `inventory_transactions.quantity_change`; `created_at`; selected date and movement filters. | Measures ledger movements; does not derive current stock. |
| Adjustment count | Count of `adjustment_in` and `adjustment_out` movements. | `inventory_transactions.created_at`; selected date/movement filters. | Does not include damage movements as adjustments. |
| Movement rows/trend | Signed movement quantities and stored before/after balances, grouped by date/month. | `inventory_transactions`; movement `created_at`; tenant- and product-matched. | No inventory valuation is supported. |

## Customers

| Metric | Business meaning and calculation | Source, date, and inclusion | Limitations |
|---|---|---|---|
| Customer order totals | Count and sum of non-cancelled sales for the selected customer population. | `customers`, `sales`; `sales.sale_date`; active records. | Customer directory can include customers with no selected orders. |
| Payments received | Sum of completed sale-receipt payments for each selected customer. | `payments.payment_date`; joined to tenant-matched, non-cancelled sales. | Refunds are not subtracted; mirrored `income` is not counted. |
| Current outstanding | Sum of current order `GREATEST(grand_total - paid_amount, 0)` for selected non-cancelled sales. | Current `sales` values; selected orders use `sale_date`. | Not historical receivable aging. |
| Last purchase date | Latest non-cancelled, non-deleted sale date across all dates. | `sales.sale_date`; all time. | Not constrained by the report range; no purchase-history semantics implied. |

## Finance

| Metric | Business meaning and calculation | Source, date, and inclusion | Limitations |
|---|---|---|---|
| Received income | Sum of income entries with `status='received'`. | `income.amount`, `income.income_date`; not soft-deleted. | Does not sum linked payment rows again. |
| Pending income | Sum with `status='pending'`. | `income`; `income_date`. | Kept separate from received income. |
| Paid expenses | Sum of expense entries with `status='paid'`. | `expenses.amount`, `expenses.expense_date`; not soft-deleted. | Does not sum linked payment rows again. |
| Pending expenses | Sum with `status='pending'`. | `expenses`; `expense_date`. | Kept separate from paid expenses. |
| Recorded net movement | Received income minus paid expenses. | Derived from the preceding two status-filtered sums and dates. | Operational arithmetic only; explicitly not profit, cash balance, or a formal P&L. |
| Category/month/payment-method breakdowns | Sums grouped by entry type, category/status, month/status, or method/status. | Income uses `income_date`; expenses use `expense_date`; cancelled entries excluded from these breakdowns. | Register rows may include cancelled entries; summaries retain pending versus completed status distinctions. |

## Unsupported metrics

The current schema and verified workflows do not establish formal profit/loss, profit margin, balance sheet, general ledger, cash/bank balance, bank reconciliation, historical receivable/payable aging, payroll, tax liability, or reliable stock valuation. These are not reported.
