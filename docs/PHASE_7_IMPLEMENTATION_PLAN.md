# BizFlow ERP - Phase 7 Implementation Plan

**Status:** Planning only  
**Selected module:** Sales Management & POS  
**Stitch references:** `h1` through `h5`

## 1. Module objective and scope

Implement the next transactional ERP module after Customer Management:

- Sales overview and analytics
- Paginated sales history and filtering
- New sale/POS workflow
- Customer and product selection
- Server-authoritative line-item, discount, tax, and grand-total calculations
- Initial and subsequent payment recording
- Order and payment status management
- Sale details and printable invoice preview

This module must not include Purchases, HR, Finance, Reports, or supplier workflows. It may use existing customer, product, inventory, payment, income, and audit data.

## 2. Exact Google Stitch reference filenames

- `design-reference/h1._bizflow_sales_overview/code.html`
- `design-reference/h2._bizflow_sales_list/code.html`
- `design-reference/h3._bizflow_create_new_sale/code.html`
- `design-reference/h4._bizflow_sale_details/code.html`
- `design-reference/h5._bizflow_invoice_preview/code.html`

Preserve the existing BizFlow design-system sidebar, topbar, canvas, indigo actions, typography, table/card styling, print rules, and responsive behavior.

## 3. Frontend pages and routes

| Stitch | React route | Frontend page | Permission |
|---|---|---|---|
| H1 | `/sales` | `features/sales/pages/SalesOverviewPage.jsx` | `sales:read` |
| H2 | `/sales/list` | `features/sales/pages/SalesListPage.jsx` | `sales:read` |
| H3 | `/sales/new` | `features/sales/pages/CreateSalePage.jsx` | `sales:create` |
| H4 | `/sales/:id` | `features/sales/pages/SaleDetailsPage.jsx` | `sales:read` |
| H5 | `/sales/:id/invoice` | `features/sales/pages/InvoicePreviewPage.jsx` | `sales:read` |

Replace the existing `/sales/*` placeholder only. Keep all routes inside `AppShell` and enforce both route permissions and backend permissions.

## 4. Backend API endpoints

| Method | Endpoint | Purpose | Permission |
|---|---|---|---|
| `GET` | `/api/sales` | Paginated sales list, filters, sorting, optional summary | `sales:read` |
| `GET` | `/api/sales/:id` | Sale, customer, line items, payments, and status | `sales:read` |
| `POST` | `/api/sales` | Atomic sale creation and stock/payment updates | `sales:create` |
| `PATCH` | `/api/sales/:id/status` | Controlled order-status transition or cancellation | `sales:update` |
| `POST` | `/api/sales/:id/payments` | Record subsequent receipt and update paid/payment status | `sales:update` or `payments:create` if seeded |
| `GET` | `/api/sales/:id/invoice` | Read-only invoice data and print payload | `sales:read` |

Every endpoint must use verified JWT/company context. Query and path resource IDs must be tenant scoped.

## 5. Controllers, services and repositories

Follow `routes -> controllers -> services -> repositories -> pg`:

- `server/src/routes/sale.routes.js`
- `server/src/controllers/sale.controller.js`
- `server/src/services/sale.service.js`
- `server/src/repositories/sale.repository.js`
- `server/src/repositories/sale-item.repository.js`
- `server/src/validators/sale.validator.js`

Payment and activity operations should reuse existing audit and database transaction helpers rather than introduce parallel transaction infrastructure.

Frontend:

- `client/src/features/sales/pages/SalesOverviewPage.jsx`
- `client/src/features/sales/pages/SalesListPage.jsx`
- `client/src/features/sales/pages/CreateSalePage.jsx`
- `client/src/features/sales/pages/SaleDetailsPage.jsx`
- `client/src/features/sales/pages/InvoicePreviewPage.jsx`
- `client/src/features/sales/store/salesSlice.js`
- `client/src/features/sales/services/salesApi.js`
- `client/src/features/sales/components/LineItemsEditor.jsx`
- `client/src/features/sales/components/PaymentPanel.jsx`

Reuse existing common layout, table, form, filter, pagination, status, modal, alert, loading, and print components.

## 6. Existing PostgreSQL tables and relationships

Direct sales relationships:

- `companies` -> `sales`
- `customers` -> `sales`
- `company_memberships` -> `sales.created_by`
- `sales` -> `sale_items`
- `products` -> `sale_items`
- `sales` -> `payments` for customer receipts/refunds
- `sales` -> `income`
- `sales` -> `inventory_transactions.reference_id`
- `activity_logs` records sale mutations

Existing constraints require composite company/customer and company/created-by relationships, and sale items use composite sale/company and product/company foreign keys.

## 7. Database schema impact assessment

**No database migration or schema change is required for the planned baseline implementation.**

Existing `sales`, `sale_items`, `customers`, `products`, `payments`, `income`, `inventory_transactions`, and `activity_logs` already support the planned module. Before implementation, verify runtime schema against `database/migrations/001_initial_schema.sql` and `database/schema.sql`; do not add tables, indexes, columns, or constraints until an explicit approved migration requirement is identified.

## 8. Redux state management

Add a `sales` Redux Toolkit slice with:

- list items and pagination
- overview summary and chart data
- selected sale, line items, and payments
- customer/product choices for sale creation
- filters, sorting, and search
- loading, saving, payment, status, and error state

Add thunks for list, detail, overview, create, status update, payment, and invoice. Reset customer/product/sale state when company context changes or the session is cleared.

## 9. RBAC permissions

Use and verify the existing seeded permissions:

- `sales:read`
- `sales:create`
- `sales:update`
- `sales:delete` if actually introduced and used

Destructive actions must remain separate from status/cancellation permissions. Customer and product endpoints used within sale creation remain independently permission gated. Do not infer user roles in the frontend; the backend is authoritative.

## 10. Multi-tenant security

- Derive `companyId` exclusively from verified authentication/company context.
- Reject request body and header company-ID overrides.
- Include `company_id` in every relevant SELECT, INSERT, UPDATE, and DELETE.
- Join customers and products by both ID and company.
- Lock only rows belonging to the authenticated company.
- Return 404 rather than data for cross-company sale/customer/product references.
- Audit mutations with company, actor membership, IP, and user agent where applicable.

## 11. Sales and payment calculations

Use integer minor units or `NUMERIC` consistently and perform final rounding server-side:

- `line_total = quantity * unit_price - line_discount`
- `subtotal = sum(line_total)`
- `tax_amount = round(subtotal - discounts, tax policy) * tax_rate`
- `grand_total = subtotal - sale_discount + tax_amount`
- `outstanding = max(grand_total - paid_amount, 0)`

Frontend totals are previews only. The API must reject negative quantities, invalid discounts, invalid tax values, overpaid payments, and mismatched client totals. Do not trust client-provided stock, price, payment status, or grand total.

## 12. Transaction and stock ledger integrity

Sale creation and payment/status mutations must use PostgreSQL transactions.

Sale creation sequence:

1. Lock and sort product IDs to prevent deadlocks.
2. Lock matching products with `SELECT ... FOR UPDATE`.
3. Validate company, active status, and available stock.
4. Recalculate prices, totals, and payment status from server data.
5. Insert the sale and sale items.
6. Decrement stock.
7. Insert `inventory_transactions` with `transaction_type = 'sale_out'`.
8. Record an initial receipt in `payments` and `income` when paid.
9. Insert `activity_logs`.
10. Commit only after all writes succeed.

Cancellation must restore stock only once, insert `sale_return`, set cancelled status, preserve historical sale data, and avoid duplicate cancellation or stock reversal.

## 13. Validation and error handling

Use `express-validator` for route parameters, query parameters, and request bodies. Validate customer/product IDs, item quantities, prices, discount/tax values, payment amount/method, and status transitions. Use centralized `AppError` and PostgreSQL constraint mapping.

Return clear 400 validation errors, 404 missing tenant resources, 409 for insufficient stock or invalid status transitions, and 422 or 409 for overpayment/amount mismatch as chosen consistently with existing API conventions.

Frontend must show loading, empty, validation, permission, and API error states without rendering stale company data.

## 14. Backend integration tests

Extend the existing Node test suite without new dependencies. Cover:

- Authentication and all sales RBAC permissions
- Tenant override and cross-company customer/product/sale rejection
- Sale list/search/filter/sort/pagination
- Server calculation of discounts, tax, subtotal, and grand total
- Initial payment and outstanding balance
- Subsequent payments, overpayment rejection, and refund behavior
- Insufficient stock rollback
- Concurrent stock access
- Atomic cancellation and exact stock reversal
- Invoice data integrity
- Audit log creation
- Customer and product soft-delete behavior

Run complete auth, dashboard, catalog/inventory, customer, and sales suites before completion.

## 15. Frontend testing strategy

No new testing dependencies. Use the production build and existing runtime environment for acceptance checks:

- Route guards and permission visibility
- Create-sale customer/product search and line-item editing
- Total recalculation, validation, and submit state
- List/filter/pagination/sort behavior
- Sale detail status and payment actions
- Invoice preview and print CSS
- Loading, empty, error, and confirmation dialogs
- Company switch and logout reset
- Desktop 1440px, tablet 768px, and mobile 375px layouts
- Console and runtime error review

## 16. Responsive design requirements

- Desktop: preserve sidebar, topbar, dense tables, overview cards, and POS form layout.
- Tablet: allow table overflow or compact columns; preserve actions and filters.
- Mobile: card/list adaptations, stacked totals and forms, horizontally usable product selectors, and full-width primary actions.
- Invoice preview: retain print layout, hide navigation/actions in print, and avoid clipped totals or table columns.

## 17. Implementation sequence

1. Verify H1-H5 references and current route placeholders.
2. Confirm runtime migration/schema and seeded sales permissions.
3. Add sales validators and repository queries.
4. Implement read-only overview and list/detail/invoice endpoints.
5. Implement atomic sale creation with stock locking and ledger writes.
6. Implement payment recording and status/cancellation transitions.
7. Add Redux slice/API service and reusable sale components.
8. Implement overview, list, create, detail, and invoice pages.
9. Add backend integration tests and execute the complete suite.
10. Run frontend production build and responsive acceptance checks.
11. Fix confirmed Phase 7 defects only.

## 18. Risks and dependencies

- Sales correctness depends on existing customer, product, inventory, payment, and RBAC implementations.
- Schema constraints must continue to match runtime behavior for payment status, sale status, and invoice uniqueness.
- Concurrent stock operations require row locks and deterministic product-ID ordering.
- Cancellation/refund semantics must be approved before implementation because they affect stock, paid amounts, payments, income, and reporting.
- Invoice number generation must remain unique per company.
- Monetary rounding, tax policy, discount scope, and payment allocation are business-rule dependencies that must be confirmed before coding.
- Print rendering may vary by browser; preserve the existing `@media print` conventions.
- This plan has no implementation-readiness dependency on supplier or purchase modules.
