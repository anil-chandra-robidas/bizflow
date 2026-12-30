# BizFlow ERP - Phase 8 Implementation Plan

**Status:** Planning only
**Selected module:** Purchases & Supplier Management
**PRD confirmation:** PRD Sections G (Supplier Management) and I (Purchase Management), plus `IMPLEMENTATION_PLAN.md` Phase 4, confirm this as the next transactional module after Sales.
**Stitch references:** `g1`, `g2`, `i1` through `i4`

## 1. Module objective and scope

Implement supplier administration and procurement using the existing PostgreSQL purchase, supplier, payment, expense, inventory, and audit tables.

Included:

- Supplier create, edit, list, detail, archive, purchase history, and outstanding-payable summaries
- Purchase overview and purchase-order list/filtering
- Purchase-order creation with server-calculated totals
- Full and partial goods receiving
- Supplier payment recording and purchase payment-status updates
- Purchase status transitions and cancellation
- Inventory receipt transactions with append-only ledger entries
- Tenant isolation, RBAC, audit logging, validation, and responsive UI

Excluded until separately approved:

- No schema changes or migrations are authorized now
- Purchase editing that reverses received goods
- Purchase returns and vendor credits
- Approvals workflow and approval-state persistence
- Freight carrier integrations
- Supplier invoice document storage
- Finance reports outside read-only purchase/supplier summaries

No implementation is authorized by this document.

## Architecture Review Addendum

### Review conclusion

Phase 8 is confirmed by the PRD and implementation documents:

- PRD G requires supplier CRUD, contact information, purchase history, and outstanding supplier payments.
- PRD I requires PO creation, supplier/product selection, quantity and amount tracking, supplier payments, status updates, and inventory increase on receipt.
- `PAGE_MAPPING.md` reserves `/suppliers`, `/suppliers/:id`, `/suppliers/new`, `/suppliers/:id/edit`, `/purchases`, `/purchases/list`, `/purchases/new`, and `/purchases/:id`.
- `DATABASE_DESIGN.md` explicitly specifies `purchases`, `purchase_items`, supplier payables, and the receive-purchase transactional workflow.
- `DATABASE_RELATIONSHIPS.md` defines purchases, purchase items, inventory, payments, expenses, and audit relationships.
- The existing database already supports partial receiving through `purchase_items.received_quantity` and `purchases.purchase_status = 'partial_received'`.
- No supplier or purchase backend implementation exists yet in `server/src`. The only supplier/purchase entries are placeholders, seed data, permissions, and database tables.
- No supplier or purchase frontend feature exists yet. The live router still serves placeholder pages for `/suppliers/*` and `/purchases/*`.

This plan is implementation-ready only after the explicit implementation approval requested by the project. It does not authorize schema, data, migration, or code changes.

### Exact Stitch and route mapping

| Stitch export | UI purpose | Route | Existing/common components |
|---|---|---|---|
| `design-reference/g1._bizflow_supplier_list/code.html` | Supplier directory, search, status summary, add action | `/suppliers` | `AppShell`, `PageHeader`, `FilterBar`, `DataTable`, `Pagination`, `StatusBadge` |
| `design-reference/g2._bizflow_supplier_details/code.html` | Supplier header, contact, payable/purchase KPIs, PO history | `/suppliers/:id` | `AppShell`, `StatCard`, `DataTable`, `PageHeader`, `StatusBadge` |
| `design-reference/f2._bizflow_add_customer/code.html` | Reusable form layout only; no customer behavior is to be copied | `/suppliers/new`, `/suppliers/:id/edit` | `FormField`, supplier form modal/page, `ConfirmDialog` |
| `design-reference/i1._bizflow_purchase_overview/code.html` | Purchase KPIs, recent POs, create/list actions | `/purchases` | `AppShell`, `StatCard`, `DataTable`, `StatusBadge` |
| `design-reference/i2._bizflow_purchase_orders/code.html` | PO table, filters, receiving/payment status | `/purchases/list` | `FilterBar`, `DataTable`, `Pagination`, `StatusBadge` |
| `design-reference/i3._bizflow_create_purchase_order/code.html` | Supplier, warehouse, delivery date, line items, summary | `/purchases/new` | Shared order builder pattern, `PurchaseLineItemsEditor`, `PurchaseSummaryCard` |
| `design-reference/i4._bizflow_purchase_order_details/code.html` | PO metadata, ordered/received quantities, receive/payment actions | `/purchases/:id` | `Modal`, `PartialReceiveTable`, `SupplierPaymentPanel`, `StatusBadge` |

The Stitch status label "In Transit" should map to existing `ordered` or `partial_received`; "Pending Approval" must not be added as a database status without an approved schema change. "Received" maps to `received`. Supplier lead-time content is not persisted by the current schema and may be omitted or labeled as unavailable in the baseline UI.

## 2. Exact Google Stitch reference filenames

### Supplier pages

- `design-reference/g1._bizflow_supplier_list/code.html`
- `design-reference/g2._bizflow_supplier_details/code.html`

G1 supplies supplier directory structure, the Add Supplier action, table columns, and responsive card behavior. G2 supplies supplier header, KPI cards, purchase history, and the Create Purchase Order action.

No dedicated Add/Edit Supplier export exists. Follow the existing customer form pattern at:

- `design-reference/f2._bizflow_add_customer/code.html`

Use it only as a form-layout and design reference for `/suppliers/new` and `/suppliers/:id/edit`; do not copy customer-specific behavior.

### Purchase pages

- `design-reference/i1._bizflow_purchase_overview/code.html`
- `design-reference/i2._bizflow_purchase_orders/code.html`
- `design-reference/i3._bizflow_create_purchase_order/code.html`
- `design-reference/i4._bizflow_purchase_order_details/code.html`

Preserve the existing AppShell, Stitch tokens, typography, indigo actions, status colors, dense tables, and 1440px/768px/375px patterns.

## 3. Frontend components and routes

Replace the current `/suppliers/*` and `/purchases/*` placeholders only.

| Stitch | React route | Frontend page | Permission |
|---|---|---|---|
| G1 | `/suppliers` | `features/suppliers/pages/SupplierListPage.jsx` | `suppliers:read` |
| G1/F2 | `/suppliers/new` | `features/suppliers/pages/SupplierFormPage.jsx` | `suppliers:create` |
| G2/F2 | `/suppliers/:id/edit` | `features/suppliers/pages/SupplierFormPage.jsx` | `suppliers:update` |
| G2 | `/suppliers/:id` | `features/suppliers/pages/SupplierDetailsPage.jsx` | `suppliers:read` |
| I1 | `/purchases` | `features/purchases/pages/PurchaseOverviewPage.jsx` | `purchases:read` |
| I2 | `/purchases/list` | `features/purchases/pages/PurchaseOrdersPage.jsx` | `purchases:read` |
| I3 | `/purchases/new` | `features/purchases/pages/CreatePurchasePage.jsx` | `purchases:create` |
| I4 | `/purchases/:id` | `features/purchases/pages/PurchaseDetailsPage.jsx` | `purchases:read` |

Route permission guards and backend permission checks are both required. Supplier detail must support a preselected supplier when navigating to `/purchases/new?supplierId=:id`.

Reusable frontend additions:

- `features/suppliers/store/suppliersSlice.js`
- `features/suppliers/services/suppliersApi.js`
- `features/purchases/store/purchasesSlice.js`
- `features/purchases/services/purchasesApi.js`
- `features/purchases/components/PurchaseLineItemsEditor.jsx`
- `features/purchases/components/ReceiveGoodsModal.jsx`
- `features/purchases/components/PartialReceiveTable.jsx`
- `features/purchases/components/SupplierPaymentPanel.jsx`
- `features/purchases/components/PurchaseSummaryCard.jsx`

Reuse existing `AppShell`, `PageHeader`, `DataTable`, `FilterBar`, `Pagination`, `StatusBadge`, `Modal`, `ConfirmDialog`, `FormField`, `EmptyState`, `LoadingSpinner`, and `AlertBanner`.

## 4. Backend API specifications

Use Express routes -> controllers -> services -> repositories -> native parameterized `pg` queries. The backend must reject client company IDs and derive the tenant exclusively from verified company context.

### Suppliers

| Method | Endpoint | Purpose | Permission |
|---|---|---|---|
| `GET` | `/api/suppliers` | Paginated, searchable supplier list with purchase/payable summaries | `suppliers:read` |
| `POST` | `/api/suppliers` | Create active supplier | `suppliers:create` |
| `GET` | `/api/suppliers/:id` | Supplier details, purchase history, outstanding payable summary | `suppliers:read` |
| `PUT` | `/api/suppliers/:id` | Update supplier details/status | `suppliers:update` |
| `DELETE` | `/api/suppliers/:id` | Soft archive supplier | `suppliers:delete` |

Supplier list filters should support search, status, sort, page, and limit. Duplicate active email must return a clear conflict. Cross-company or soft-deleted supplier IDs must return 404.

Supplier query contract:

- `GET /api/suppliers?search=&status=all|active|inactive&sortBy=companyName|contactPerson|outstanding|createdAt&sortOrder=asc|desc&page=1&limit=20`
- `POST /api/suppliers` body: `companyName`, `contactPerson`, `email`, `phone`, `address`, `taxNumber`, `paymentTerms`, `status`, `notes`
- `PUT /api/suppliers/:id` body: the same supplier fields, with server validation of active status and partial fields
- `DELETE /api/suppliers/:id`: soft-delete; reject or explicitly archive only when no active purchase dependency requires a separate policy

Supplier list/detail derived fields:

- `totalPurchases = SUM(purchases.grand_total)` for non-cancelled POs
- `outstandingPayable = SUM(GREATEST(purchases.grand_total - purchases.paid_amount, 0))` for non-cancelled POs
- `purchaseHistory` joins `purchases` by `supplier_id` and `company_id`, newest first

Phone duplicate handling:

1. Normalize the submitted phone consistently (trim, and optionally remove formatting) only if the project adopts one canonical function.
2. Query active suppliers for the same company with the normalized or raw value.
3. Return 409 for an active duplicate.
4. Allow reuse after soft archive.
5. Record the database-level phone index gap; do not claim hard uniqueness.

### Purchases

| Method | Endpoint | Purpose | Permission |
|---|---|---|---|
| `GET` | `/api/purchases/overview` | Purchase KPIs and recent POs | `purchases:read` |
| `GET` | `/api/purchases` | Paginated/search/filter/sort purchase list | `purchases:read` |
| `POST` | `/api/purchases` | Create an atomic ordered purchase (baseline default) | `purchases:create` |
| `GET` | `/api/purchases/:id` | PO, supplier, line items, payments, receiving state | `purchases:read` |
| `PATCH` | `/api/purchases/:id/status` | Controlled status transition or cancellation | `purchases:update` or `purchases:delete` for cancellation |
| `POST` | `/api/purchases/:id/receive` | Full or partial receipt and stock increase | `purchases:update` |
| `POST` | `/api/purchases/:id/payments` | Record partial/full supplier payout | `purchases:update` |

Purchases are created with `paid_amount = 0` and `payment_status = 'pending'`.

Do not accept initial-payment fields such as `paidAmount`, `paymentMethod`, or `paymentReference` in `POST /api/purchases`. Record any supplier payment only through `POST /api/purchases/:id/payments`. That payment endpoint must insert the `payments` row, insert the related `expenses` row, update `purchases.paid_amount` and `purchases.payment_status`, and insert the audit log in one PostgreSQL transaction.

Purchase query contract:

- `GET /api/purchases/overview`
- `GET /api/purchases?search=&supplierId=&purchaseStatus=all|draft|ordered|partial_received|received|cancelled&paymentStatus=all|pending|partial|paid&startDate=&endDate=&sortBy=poNumber|orderDate|grandTotal|paymentStatus|purchaseStatus|createdAt&sortOrder=asc|desc&page=1&limit=20`
- `POST /api/purchases` body: `supplierId`, `orderDate`, `expectedDate`, `warehouseLocation`, `discountAmount`, `taxAmount`, `notes`, and `items[{productId, quantity}]`
- `GET /api/purchases/:id`
- `PATCH /api/purchases/:id/status` body: `{ "purchaseStatus": "draft|ordered|cancelled" }`
- `POST /api/purchases/:id/receive` body: `{ "items": [{ "purchaseItemId": 123, "receivedQuantity": 5 }] }`; a full-receive convenience action may send `receiveAll: true` only if server validation derives quantities, rather than trusting a full-received flag
- `POST /api/purchases/:id/payments` body: `amount`, `paymentMethod`, `referenceNumber`, `notes`

Status endpoint rules:

- `draft -> ordered`: permitted before receipt.
- `ordered -> cancelled`: permitted before receipt.
- `draft -> cancelled`: permitted.
- `ordered/partial_received/received -> ordered/draft/status rewind`: prohibited.
- `partial_received/received -> cancelled`: prohibited without approved reversal workflow.
- `receive` is server-driven; it must update `partial_received` or `received` rather than accepting an arbitrary client status.

## 5. Database table mappings

No DDL, migration, or schema change is permitted by this planning review. The receipt-event migration identified by the replay decision requires separate approval before implementation.

| Feature | Existing table(s) |
|---|---|
| Supplier directory and history | `suppliers`, `purchases`, `payments` |
| Purchase header | `purchases` |
| Purchase line snapshots | `purchase_items` |
| Goods receipts | `purchase_items.received_quantity`, `inventory_transactions` |
| Stock increase | `products.stock_quantity`, `inventory_transactions.transaction_type = 'purchase_in'` |
| Supplier payout | `payments.payment_type = 'purchase_payout'`, `payments.purchase_id` |
| Purchase payment status | `purchases.paid_amount`, `purchases.payment_status` |
| Supplier expense/outflow | `expenses.supplier_id`, `expenses.payment_id` |
| Audit trail | `activity_logs` |
| Actor and tenant | `company_memberships`, `companies` |

Existing status constraints:

- Purchase: `draft`, `ordered`, `partial_received`, `received`, `cancelled`
- Payment: `pending`, `partial`, `paid`, `overdue` (the database constraint permits `overdue`, but the baseline derivation does not use it)
- Supplier: `active`, `inactive`
- Inventory receipt transaction: `purchase_in`

### Supplier field mapping

| API/UI field | Existing column | Validation/mapping |
|---|---|---|
| `companyName` | `suppliers.company_name` | Required, 1-200 chars |
| `contactPerson` | `suppliers.contact_person` | Optional, max 150 chars |
| `email` | `suppliers.email` | Optional normalized email, max 255 chars; unique among active supplier rows in the company |
| `phone` | `suppliers.phone` | Optional, max 50 chars; baseline application-level normalized duplicate check |
| `address` | `suppliers.address` | Optional text |
| `taxNumber` | `suppliers.tax_number` | Optional, max 100 chars |
| `paymentTerms` | `suppliers.payment_terms` | Required enum at application level: retain existing catalog values such as `due_on_receipt`, `net_15`, `net_30` only if consistently defined |
| `status` | `suppliers.status` | `active` or `inactive` |
| `notes` | `suppliers.notes` | Optional text |

The schema has an active case-insensitive unique email index but no unique phone index or phone column constraint. Duplicate-phone detection can be application-level for the baseline, with a transaction/row check and 409 response, but it is not race-safe at the database layer. An approved partial unique index or normalized phone column would be required for hard database enforcement.

### Purchase field mapping

| API/UI field | Existing column | Validation/mapping |
|---|---|---|
| Supplier | `purchases.supplier_id` | Composite supplier/company lookup; supplier must exist and be active |
| Created by | `purchases.created_by` | Verified company membership user ID |
| PO number | `purchases.po_number` | Server-generated; unique active per company |
| Order date | `purchases.order_date` | Server/default date or validated ISO date |
| Expected date | `purchases.expected_date` | Optional; must not precede order date |
| Received timestamp | `purchases.received_at` | Set only on full receipt |
| Warehouse | `purchases.warehouse_location` | Required; baseline default `Main Warehouse` |
| Subtotal | `purchases.subtotal` | Server-calculated `NUMERIC(14,2)` |
| Discount | `purchases.discount_amount` | Server-calculated/validated non-negative, not exceed subtotal |
| Tax | `purchases.tax_amount` | Server-calculated/validated non-negative |
| Grand total | `purchases.grand_total` | Server-calculated; non-negative |
| Paid amount | `purchases.paid_amount` | Non-negative and never greater than grand total |
| Payment status | `purchases.payment_status` | Server-derived `pending`, `partial`, or `paid` |
| Purchase status | `purchases.purchase_status` | Server-derived/controlled existing enum |
| Ordered quantity | `purchase_items.quantity` | Positive integer |
| Received quantity | `purchase_items.received_quantity` | Server-managed, `0 <= received_quantity <= quantity` |
| Unit cost | `purchase_items.unit_cost` | Tenant-owned `products.purchase_price`, resolved and snapshotted at PO creation; client `unitCost` is rejected |
| Line total | `purchase_items.line_total` | `ROUND(quantity * unit_cost, 2)` snapshot stored with two-decimal precision |
| Product snapshot | `purchase_items.product_name`, `purchase_items.sku` | Snapshot at PO creation |

### Relationship and constraint findings

Confirmed supported relationships:

- `purchases.supplier_id` has a composite FK to `suppliers(id, company_id)`.
- `purchases.created_by` has a composite FK to `company_memberships(user_id, company_id)`.
- `purchase_items.purchase_id` has a composite FK to `purchases(id, company_id)`.
- `purchase_items.product_id` has a composite FK to `products(id, company_id)`.
- `purchase_items.received_quantity` has the existing database guard `0 <= received_quantity <= quantity`.
- `inventory_transactions` has product/company and membership/company guards plus sign and quantity math constraints.
- `payments.purchase_id` and `purchase_payout` are enforced by the XOR check.
- `expenses.supplier_id` and `expenses.payment_id` are existing optional supplier/payment links.

Identified gaps for application enforcement or future approved schema work:

- `suppliers` has no active phone unique index.
- `purchase_items` has no `UNIQUE (purchase_id, product_id)` constraint. Baseline creation and receipt APIs must reject duplicate products.
- `payments.purchase_id` is not a composite `(purchase_id, company_id)` FK. The XOR constraint prevents a sale target, but application row locks and company checks remain mandatory.
- `expenses.supplier_id` and `expenses.payment_id` are not composite tenant guards. Supplier and payment must be explicitly verified in the same company before insertion.
- The inventory ledger has no receipt-event or idempotency key. The baseline therefore requires an explicit, minimal receipt-event migration before replay-safe receiving may be implemented.
- The schema has no purchase approval column/status. Use existing statuses only.

Because the schema has no dedicated freight/handling or supplier lead-time column, freight and lead-time must not be fabricated or silently stored in unrelated fields. Freight/handling can remain out of baseline until an approved migration. Supplier lead time can remain N/A or a frontend-only planning hint until a schema change is approved.

## 6. Purchase calculations

Use `NUMERIC(14,2)` and PostgreSQL/server-side rounding. Frontend totals are previews only.

- `unit_cost = ROUND(products.purchase_price, 2)`
- `line_total = ROUND(quantity * unit_cost, 2)`
- `subtotal = ROUND(SUM(line_total), 2)`
- `discount_amount = ROUND(discount_amount, 2)`
- `tax_amount = ROUND(supplied tax amount, 2), default 0.00`
- `grand_total = ROUND(subtotal - discount_amount + tax_amount, 2)`
- `outstanding = ROUND(GREATEST(grand_total - paid_amount, 0), 2)`

All computed values and persisted monetary columns must retain exactly two-decimal precision. Do not sum JavaScript floating-point values or persist an unrounded client total.

For baseline purchase line cost, derive `unit_cost` from the tenant-owned product's `products.purchase_price`; do not accept `unitCost` in `POST /api/purchases`. Lock and validate the product in the same company, snapshot the resolved cost as `purchase_items.unit_cost`, and never update historical PO cost when `products.purchase_price` later changes. Negotiated cost support is excluded and would require a separately approved contract and schema/accounting decision.

For a supplier payment:

- Reject amounts less than `0.01`
- Reject amounts greater than the outstanding balance
- Update paid amount and derive `pending`, `partial`, or `paid`
- Insert `payments` and matching `expenses` in the same PostgreSQL transaction
- Return 404 for cross-company PO or supplier references

The baseline does not derive or filter `overdue`. Verified purchase/payment fields do not contain a payment due date: `purchases.expected_date` is an expected delivery/receipt date, `suppliers.payment_terms` is a payment-term label, and neither is a reliable due-date value. `purchases.payment_status` and `payments.status` are the only existing payment-state fields, and `purchases.payment_status` can store `overdue` only by an unverified external/manual mechanism. Therefore remove `overdue` from the baseline API filter and derive baseline payment status only as:

- `pending` when `paid_amount = 0`
- `partial` when `0 < paid_amount < grand_total`
- `paid` when `paid_amount = grand_total`

Do not derive payment overdue status from `purchases.expected_date`.

Do not trust client totals, received quantities, stock balances, payment status, or PO number.

## 7. PostgreSQL transaction strategy

Every purchase create, receive, payment, status mutation, and archive operation must use `BEGIN`/callback/`COMMIT`/`ROLLBACK` through the existing `withTransaction` helper. No ORM or Prisma usage is allowed.

### Purchase creation

The baseline default is `purchase_status = 'ordered'` at creation because `purchases.purchase_status` already defaults to `ordered` in the schema and the Stitch create flow submits a PO for purchasing. `draft` remains an existing valid database state, but baseline creation should not use it unless a separately approved draft workflow is introduced. An `ordered` PO may be received immediately, while `draft` must not receive stock.

1. Lock company context and validate supplier with `supplier_id + company_id`.
2. Validate and sort unique product IDs to prevent deadlocks.
3. Reject duplicate `productId` values before transaction writes.
4. Lock product rows with `SELECT ... FOR UPDATE`.
5. Validate active tenant-owned products and positive integer quantities.
6. Resolve `unit_cost` from each locked product's `products.purchase_price` and reject a client-supplied `unitCost` rather than accepting or silently ignoring it.
7. Recalculate line totals, subtotal, discount, tax, and grand total with the two-decimal rules above.
8. Generate a company-scoped PO number while holding the company row lock inside the transaction.
9. Insert `purchases`.
10. Insert `purchase_items` with `received_quantity = 0`.
11. Insert `activity_logs`.
12. Commit only if every write succeeds.

No stock change occurs on creation.

PO-number uniqueness is verified by `uq_purchases_company_po_active`, a partial unique index on `(company_id, UPPER(po_number)) WHERE deleted_at IS NULL`. To prevent concurrent numbering races without schema changes, lock the tenant company row inside each purchase transaction and generate the next `PO-YYYY-NNNN` value from the existing active/soft-delete-filtered company rows. The company-row lock serializes same-company PO numbering; the unique index remains the final duplicate guard. If soft-deleted POs are reused or excluded, the index permits a reused PO number only where no active row exists. No concurrent PO-generation implementation exists yet, so this sequence is a plan for Phase 8 and must be implemented consistently with the existing date/number convention.

### Full receiving

1. Validate `Idempotency-Key` and canonicalize the full-receive payload before any stock mutation.
2. Begin the PostgreSQL transaction.
3. Lock the purchase row (`FOR UPDATE OF p`) and all purchase items/product records in deterministic order.
4. Check `purchase_receipt_events` by `(company_id, idempotency_key)`.
   - Exact canonical hash: return the stored status/body after commit without mutations.
   - Different canonical hash: return `409` and roll back.
5. Require `purchase_status IN ('ordered', 'partial_received')`; a `draft` PO has not been confirmed and must not receive stock.
6. For each line, calculate `receiveQuantity = quantity - received_quantity`.
7. Set `received_quantity = quantity` for every line.
8. For each line with a remaining quantity, lock the product and add the remaining quantity to `stock_quantity`.
9. Insert one `purchase_in` ledger row for each received remaining quantity.
10. Set `purchase_status = 'received'` and `received_at = NOW()`.
11. Insert the activity log.
12. Insert the receipt event with status/body before commit.
13. Commit atomically.

### Partial receiving

1. Validate `Idempotency-Key` and canonicalize the partial payload before any stock mutation.
2. Begin the PostgreSQL transaction.
3. Lock the purchase and all target purchase items in a deterministic order.
4. Lock the target product rows in sorted product-ID order.
5. Check `purchase_receipt_events` by `(company_id, idempotency_key)`.
   - Exact canonical hash: return the stored status/body after commit without mutations.
   - Different canonical hash: return `409` and roll back.
6. Require the PO to be `ordered`, `partial_received`, or an approved receiving state.
7. Accept one quantity for each PO line.
8. Reject duplicate `purchaseItemId` values in the single receiving request.
9. Reject any quantity that is negative or exceeds `quantity - received_quantity`.
10. Reject an empty receipt payload.
11. Increment each line's `received_quantity` only.
12. Lock and increment each product stock exactly once.
13. Insert a separate `purchase_in` ledger row for each received quantity.
14. Derive status:
   - all quantities received: `received`
   - some quantities received: `partial_received`
   - no quantities received: preserve `ordered`
15. Set `received_at` only when fully received.
16. Insert the activity log.
17. Insert the receipt event with status/body before commit.
18. Commit atomically.

The existing purchase-item constraint already guarantees `0 <= received_quantity <= quantity`.

#### Receipt replay/idempotency limitation

The current schema does not persist a receive request ID or receipt event ID. UI button disabling is not an idempotency guarantee: a repeated HTTP request may arrive after a timeout, connection retry, browser retry, proxy retry, or double submission even if the UI prevented one visible button click.

**Root cause:** partial/full receive is currently derived only from mutable state (`purchase_items.received_quantity` and `purchases.purchase_status`). A received request has no durable identity, so PostgreSQL has no persisted record that can prove that a retried request was already applied.

**Final baseline decision:** use database-backed idempotency for full and partial receiving. Transaction locks remain required for concurrency, but they are not sufficient by themselves to provide replay-safe application behavior. The baseline also requires a minimal schema migration, described below, before receiving implementation starts.

##### Recommended solution

Add one receipt-event table rather than adding duplicate-special-case columns to `inventory_transactions`:

- `purchase_receipt_events`
- `id` BIGINT identity primary key
- `company_id` BIGINT NOT NULL
- `purchase_id` BIGINT NOT NULL
- `created_by` BIGINT NOT NULL
- `idempotency_key` VARCHAR(128) NOT NULL
- `request_hash` CHAR(64) NOT NULL
- `created_at` TIMESTAMPTZ NOT NULL
- `response_status` SMALLINT NOT NULL
- `response_body` JSONB NOT NULL
- Unique key `(company_id, idempotency_key)`
- Composite foreign key `(purchase_id, company_id)` to `purchases(id, company_id)`
- Composite foreign key `(created_by, company_id)` to `company_memberships(user_id, company_id)`

The key is a client-generated opaque UUID/ULID. The UI should create it once for a receive submission and retain it for retries. The backend receives `Idempotency-Key` in the request and stores a SHA-256 hash of the canonical receive payload in `request_hash`. Add baseline checks that `idempotency_key` is non-empty and at most 128 characters, and that `request_hash` is exactly a lowercase 64-character hexadecimal SHA-256 digest. `response_status` and `response_body` preserve the accepted original API outcome for exact replay.

The receive transaction will:

1. Lock the tenant purchase and purchase items in deterministic order, then lock the target product rows.
2. Validate remaining quantities and the canonical payload hash.
3. Check `purchase_receipt_events` by `(company_id, idempotency_key)`.
4. If a matching event exists and `request_hash` matches, return the original replay outcome without updating stock or received quantities.
5. If the key exists with another payload hash, reject the request as `409` key reuse/mismatched payload.
6. On a new request, insert the receipt event, apply purchase-item and product updates, insert the purchase inventory ledger rows, and commit atomically.

The event insert is made inside the same transaction as all stock and receipt writes. A commit makes the event and stock changes visible together; a rollback removes every write, so a crashed or failed request can safely be retried.

##### Finalized migration design

The implementation migration must be a forward-only file named `002_purchase_receipt_events.sql`, following the existing migration convention:

- SQL-only DDL, with no `BEGIN`, `COMMIT`, or `ROLLBACK` statements.
- Executed by `migrate.js` inside its existing advisory lock and migration transaction.
- Add a new table only; do not edit `001_initial_schema.sql`, existing business records, or existing domain tables.
- Use `id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`.
- Use `company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT`.
- Use `(purchase_id, company_id)` as a composite foreign key to `purchases(id, company_id) ON DELETE RESTRICT`.
- Use `(created_by, company_id)` as a composite foreign key to `company_memberships(user_id, company_id) ON DELETE RESTRICT`.
- Add `UNIQUE (company_id, idempotency_key)`.
- Add an index on `(company_id, purchase_id, created_at DESC)` for audit/diagnostics.
- Add checks for key length/non-blank, SHA-256 format, and a successful HTTP status range (`response_status BETWEEN 200 AND 299`) because events represent successfully committed receives in the baseline.
- Store `response_body` as JSONB; do not store dynamic timestamps or headers that would make exact replay semantically misleading.

Migration validation dependency:

- The existing offline validator assumes every required table in `REQUIRED_TABLES` must be declared by `001_initial_schema.sql`.
- `purchase_receipt_events` will be introduced by `002_purchase_receipt_events.sql`, not by `001_initial_schema.sql`.
- Implementation must therefore add a migration-safe post-migration verification mechanism or an explicitly separate post-Phase-8 table expectation; it must not append `purchase_receipt_events` to the existing initial-table list in a way that makes offline validation falsely reject `001_initial_schema.sql`.
- The migration runner change is supporting migration infrastructure, not a business-module change, and is required for the new table to be meaningfully verified after deployment.

Canonical receipt payload hash inputs:

- Full receive: the server-validated canonical object `{ "purchaseId": <id>, "mode": "full", "items": [] }`.
- Partial receive: the server-validated canonical object `{ "purchaseId": <id>, "mode": "partial", "items": [{ "purchaseItemId": <id>, "receivedQuantity": <integer> }] }`, sorted by `purchaseItemId` and containing no duplicate IDs.
- The hash is SHA-256 over the server-generated compact JSON text with fixed key order, not over raw request bytes or a client-provided hash.
- The `purchaseId` path value is included, so a key reused against another PO necessarily produces a payload mismatch.

No backfill is required because no existing Phase 8 receive implementation or receipt event rows exist. Existing history will have no idempotency event and cannot retroactively prove replay identity.

Rollback policy:

- The migration runner automatically rolls back the DDL and `schema_migrations` insert if any migration statement fails.
- On production/staging, preserve the documented pre-migration `pg_dump` requirement and prefer a later compensating forward migration rather than destructive table changes.
- Before deployment of a migration or implementation, this planning step requires separately approved migration execution.

##### API contract

Both receive modes use `POST /api/purchases/:id/receive`:

- Require `Idempotency-Key` for every request.
- Reject missing or blank keys with `400`.
- Reject keys longer than 128 characters or keys not matching the baseline opaque ASCII pattern `[A-Za-z0-9._~-]{1,128}` with `400`. The header must not be whitespace-trimmed and silently accepted.
- Return `409` when the key is already stored for the company and the canonical payload hash differs.
- Return `400` for invalid payload, `404` for a missing/cross-company PO, and `409` for over-receive or receiving a terminal/cancelled/draft PO.
- The accepted `201` or `200` status is implementation detail at the route level; store and replay the exact stored status/body. The baseline may use `200` consistently for both full and partial receives unless a separate response convention is approved.

Client behavior:

- Generate one key for the full receive action or one receive-submit operation.
- Retain it across UI disable/re-enable, network timeout, proxy retry, and page retry.
- Send the same key and same canonicalized purchase line quantities on every retry.
- After an exact replay, render the original PO/stock outcome and do not issue a second mutation request.

No idempotency key is added to PO creation or supplier payment endpoints by this receive decision. Those endpoints remain separate implementation concerns and must not be conflated with receipt replay.

##### Application locking versus database idempotency

| Approach | Protection | Limitations |
|---|---|---|
| Purchase/purchase-item/product `FOR UPDATE` plus remaining-quantity checks | Serializes concurrent receives in one application. A second request waits, then sees remaining quantities and cannot add the same goods twice. It is sufficient to prevent oversupply from two normal concurrent receive requests. | It does not persist a receive request identity. A timeout or process retry has no database record from which to return the original outcome, and lock-only behavior may be bypassed or implemented inconsistently by future transaction paths. |
| Database-backed receipt event plus the same transaction locks | Survives retries across connections, proxies, processes, and timeouts; makes the receive outcome durable and detects key reuse; prevents replayed stock/ledger writes even if a request arrives after the original commit. | Requires a migration and key-generation/hash handling. Keys must be retained by clients and retained indefinitely by the baseline. It does not protect callers that do not send a key. |

`FOR UPDATE` locking remains mandatory even with idempotency. It prevents a new receipt and replay lookup from observing or changing intermediate state, and it serializes legitimate concurrent receipts that intentionally add different quantities.

##### Replay protection strategy

- Require `Idempotency-Key` on full and partial receive endpoints.
- Reject missing, blank, over-length, or malformed keys with `400`.
- Hash the canonical purchase ID and line-item quantities with the server, never trust a client-provided hash.
- Scope uniqueness to `company_id`.
- Return the original accepted replay result for an exact key plus payload match, with no stock or ledger mutation.
- Reject key reuse for a different payload with `409`.
- Do not use UI state, button disabling, or HTTP retry configuration as idempotency control.

The purchase row lock serializes all receive attempts for the same PO. The event-table unique key `(company_id, idempotency_key)` additionally prevents cross-PO key reuse. If PostgreSQL reports `23505` for a concurrent event insert, the receiving transaction rolls back and the API re-reads the committed event to return `409` for the mismatched payload; no stock or ledger writes have committed.

This baseline is replay-safe for stock and ledger writes and returns the stored HTTP status/body. It does not replay unrelated headers or dynamic PO fields that may have changed after the original successful receive.

##### Database impact

- Add `purchase_receipt_events` and its tenant/purchase/membership constraints and unique index.
- Add no line-level JSON payload or ledger duplication columns for the baseline.
- No existing rows require backfill because Phase 8 has no prior purchase receiving implementation.
- No updates or deletes to existing purchases, purchase items, products, or inventory transactions are required.
- Existing received/full/partial constraints remain the validation floor.

The migration is necessary for replay-safe baseline behavior. Deferring the migration is not a no-risk baseline; it is an explicit acceptance of duplicate uncertainty and ambiguous retries. The separate implementation approval remains required before code or migrations are applied.

### Supplier payment

1. Lock the purchase row.
2. Reject cross-company, cancelled, and overpay states.
3. Generate a payment number and expense number transactionally.
4. Insert `payments` with `purchase_payout` and `purchase_id`.
5. Insert matching `expenses` with supplier/payment links.
6. Update paid amount and payment status.
7. Insert audit log.
8. Commit atomically.

Payment relationship rules:

- `payments.purchase_id` must match the locked PO and current `company_id`.
- `payments.payment_type = 'purchase_payout'`.
- `expenses.supplier_id` must match `purchases.supplier_id`, and `expenses.payment_id` must reference the just-created payment.
- `expenses.category` and accounting classification require verification. The existing seed data uses `Inventory Purchase` for a supplier purchase payout (`database/seeds/seed.sql`) and links `expenses.supplier_id` and `expenses.payment_id`, but the schema has no purchase-to-inventory-asset or capitalization rules and `expenses` is a general operating-expense table.
- Baseline may follow the existing seed's explicit `Inventory Purchase` category, but the implementation must not claim that this is confirmed inventory-asset accounting. Whether a purchase payout should be an expense, inventory asset, or accounts-payable settlement is an unresolved accounting interpretation. Do not invent balancing entries or remove the expense linkage because it is seeded without a separately verified accounting design.
- `vendor_name` may be the supplier snapshot name.
- `expenses.amount = payment amount`, not the full PO grand total.
- `expenses.status = 'paid'`; `expenses.payment_method`, `reference_number`, and `recorded_by` match the payment.
- Both insert operations and the PO paid-status update occur in the same transaction.

Remaining payment and accounting risks:

- The purchase schema has no `due_date` or supplier-payment terms-derived due date. It therefore has no verified source for an overdue purchase payment status.
- Baseline purchase `payment_status` must be derived only from `paid_amount`: `pending` at zero, `partial` between zero and `grand_total`, and `paid` at `grand_total`. Do not derive or display `overdue`.
- The database permits `payment_status = 'overdue'`, but the baseline does not calculate or write it.
- Partial supplier-payment retries have no dedicated idempotency mechanism in this receipt-event design. Purchase row locking and overpayment checks prevent overpaying, but they do not persist an original payment response or guarantee replay-safe duplicate protection for retrying the same partial payment request.
- A payment replay risk decision is separate from goods receipt replay. A separately approved payment idempotency key/table or endpoint contract is required before claiming supplier payment replay safety.
- `payments` plus `expenses` currently record a supplier payout, but the schema does not establish whether inventory purchase payouts belong in inventory assets, accounts payable, or general operating expenses.
- The baseline may use the existing seed's `Inventory Purchase` expense category only as a compatibility mapping. It must not claim verified inventory-asset accounting or add AP/asset balancing entries without separate accounting sign-off.
- Initial purchase payments remain prohibited on `POST /api/purchases`; only `POST /api/purchases/:id/payments` may set a non-zero paid amount.

### Cancellation

Only POs that have not received stock should be cancellable in baseline. Cancellation must use `purchases:delete` and reject received/partial-received POs unless an approved reversal workflow is introduced.

## 8. Inventory ledger integration

Every goods receipt adds immutable `inventory_transactions` with:

- `company_id`
- `product_id`
- `created_by`
- `transaction_type = 'purchase_in'`
- positive `quantity_change`
- exact `quantity_before`
- exact `quantity_after`
- `reference_type = 'purchase'`
- `reference_id = purchase.id`
- `reference_code = po_number`
- PO warehouse location
- descriptive notes

Partial receipts create separate ledger entries for each physical receipt event. Creation/payment/status mutations must not alter stock. Cancelled receipts must not add stock unless a separate approved reversal type/migration is added.

Every committed receipt event must correspond to one accepted stock application. Reprocessing an exact event must not create another activity log or inventory transaction. A mismatch must not consume or alter stock and must not create an event or activity log.

## 9. RBAC and tenant isolation

Existing seeded permissions:

- `suppliers:read`
- `suppliers:create`
- `suppliers:update`
- `suppliers:delete`
- `purchases:read`
- `purchases:create`
- `purchases:update`
- `purchases:delete`
- `inventory:read`
- `finance:read` / `finance:create` where expense visibility is part of existing finance behavior

Backend routes must remain authoritative. Frontend button and route visibility are UX only.

Tenant requirements:

- Derive `companyId` from JWT/session and active membership context.
- Never accept body/header/query company IDs.
- Include `company_id` in supplier, PO, item, payment, expense, ledger, and audit queries.
- Use `(id, company_id)` or composite joins for supplier, PO, product, and purchase-item lookups.
- Lock only tenant-owned rows.
- Return 404 rather than 403 for cross-company resource IDs, while retaining 403 for authenticated permission denial.
- Reset supplier/purchase Redux state on company switch or logout.

## 10. Validation and error handling

Use `express-validator` for all route parameters, query parameters, and JSON bodies.

Validate:

- Supplier name, contact, email, phone, address, payment terms, status, and notes
- Supplier and PO positive integer IDs
- Unique PO line products
- Positive integer quantities and positive/non-negative costs
- `quantity <= 100000` as a configured API guard
- Receive quantities against remaining quantities
- Discount, tax, and payment amount bounds
- PO date and expected-date ordering
- Payment method enum and reference length
- Controlled status transitions

Use centralized `AppError` and PostgreSQL constraint mapping.

Expected status codes:

- `400`: malformed/validation or invalid date/amount
- `404`: missing tenant resource
- `409`: duplicate active supplier email, insufficient remaining receive quantity, invalid status transition, overpayment, or cancelled PO mutation
- `403`: missing RBAC permission

Frontend states:

- loading, empty, permission denied, stale-company reset, inline field errors, API alert, confirmation dialogs
- disable duplicate submits
- keep received quantities and outstanding balances after server response
- no stale supplier/PO data on company switch

## 11. Test coverage

Use the existing Node test runner and native HTTP/fetch integration pattern. No new test framework or database dependency is required.

Backend suites should cover:

- Supplier CRUD, validation, archive, duplicate email, and cross-company isolation
- Supplier purchase history and outstanding-payable calculations
- RBAC for every supplier and purchase route
- PO creation and exact server totals
- Duplicate supplier/product line rejection
- Supplier/ product cross-company rejection
- PO number uniqueness
- Full receiving: stock and ledger reconciliation, status, audit
- Partial receiving: remaining quantities, repeated status derivation, ledger rows, and stock exactness
- Over-receive and invalid receive payload rejection
- Duplicate `purchaseItemId` rejection and repeated receive-request behavior
- Idempotency key required, replay exact-payload returns no duplicate mutation, mismatched-payload key reuse returns `409`
- Concurrent replay of the same key with one first-time receipt and two parallel requests; exactly one stock/ledger application
- Exact replay returns the original stored status and JSON body
- Replay does not create a duplicate activity log
- Concurrent reuse of one key across two different POs returns `409` for the mismatched payload and leaves both POs unchanged
- Receipt event, received quantities, stock, ledger, and activity log rollback together when any insert/update fails
- Missing, blank, malformed, and over-128-character headers return `400`
- Concurrent receive serialization and no oversupply
- Supplier payments, full/partial status, overpayment rejection
- Expense/payment atomicity
- Purchase cancellation rules
- Transaction rollback when a later insert or ledger update fails
- Cross-company list/detail/payment/receive attempts
- Company switch/logout isolation
- Activity log creation for all mutations

Frontend/build acceptance:

- Route and permission guards
- Supplier list/detail/create/edit flows
- Purchase list/detail/create flows
- Partial receive modal and remaining quantity display
- Payment panel with outstanding balance
- Server-authoritative totals
- Loading, empty, validation, confirmation, and error states
- Desktop 1440px, tablet 768px, mobile 375px
- Console/runtime error review
- Production build

## 12. Responsive UI requirements

- Desktop: retain sidebar, topbar, KPI cards, dense purchase tables, and two-column PO form.
- Tablet: collapse/overflow tables safely; preserve filters, receive/payment actions, and summary cards.
- Mobile: card/list adaptations, stacked supplier and PO metadata, full-width actions, usable line-item controls, and no clipped numeric columns.
- Receiving: quantities and remaining amounts must remain visible in stacked/mobile layouts.
- Supplier detail: KPI cards and purchase history must stack or scroll without losing actions.

## 13. Implementation sequence

1. Add supplier repositories/services/controllers/routes/validators and replace G1/G2 placeholders.
2. Add supplier Redux API/store and pages for list, create/edit, detail.
3. If separately approved, add the `purchase_receipt_events` migration before receive repositories/services.
4. Add purchase repositories/services/controllers/routes/validators behind placeholder-free routes.
5. Add purchase overview and list pages.
6. Add create-PO line-item editor and server-calculated summary.
7. Add purchase detail, full receive, and partial receive UI/API.
8. Add supplier payment UI/API and expense linkage.
9. Add controlled status/cancellation behavior.
10. Add backend integration tests and run the complete suite.
11. Add/verify frontend production build and 1440px, 768px, 375px layouts.
12. Stop for approval; do not migrate or deploy.

## 14. Risks and dependencies

| Risk/dependency | Mitigation |
|---|---|
| Existing schema lacks freight/handling and supplier lead-time fields | Do not add fields or migrations; omit or label unavailable until approved schema work |
| Partial receiving needs exact replay safety | Baseline requires the purchase receipt-event migration and `Idempotency-Key`; UI disabling alone is insufficient |
| Concurrent receives can overshoot or race | Lock purchase and purchase items in deterministic order; lock product rows |
| Supplier deletion may conflict with POs/payments | Soft-delete only; reject/resolve active POs or referenced records |
| Overpayment or inconsistent status | Recalculate server-side paid amount and outstanding under the purchase-row lock |
| Stock/ledger drift | Every receive updates product and ledger in the same transaction |
| Cross-company payment or receive | Composite tenant joins and 404 resource checks |
| `expenses` and `payments` tenant consistency | Insert both in same transaction with supplier/payment and membership links |
| PO line snapshot integrity | Snapshot product name/SKU/unit cost but never let later product edits mutate historical PO items |
| Status semantics differ from Stitch labels | Map Stitch "In Transit" to existing `ordered`/`partial_received`; "Pending Approval" to approved baseline without a separate schema status if approval is out of scope |
| Large mobile tables | Use existing card/list patterns and retain horizontal scroll only where numerics require it |
| Supplier phone uniqueness is not database-enforced | Baseline uses normalized application duplicate checks; approve a future partial index before claiming race-safe phone uniqueness |
| Duplicate PO products are not database-enforced | Reject duplicate `productId` values in creation and duplicate `purchaseItemId` values in one receive request |
| Cross-table tenant links are not all composite FKs | Explicitly verify company ownership for payment/purchase, expense/payment, and expense/supplier rows |
| Receive replay is not protected for clients that omit the key | Reject missing keys on receive endpoints; document that callers outside the HTTP API cannot claim replay safety |
| Receipt key/data lifecycle or key reuse is handled incorrectly | Retain events without baseline expiry, scope by company, validate canonical payload hash, and reject mismatches |
| Supplier payment replay may duplicate paid amounts or expense records | Separate payment idempotency/replay contract is required before claiming replay-safe payouts; purchase locks and overpayment checks remain mandatory |
| Purchase overdue status lacks a verified due date | Do not calculate or persist overdue purchases; derive only pending/partial/paid from paid amount |
| Purchase payout accounting is ambiguous | Preserve the seeded `Inventory Purchase` mapping only as compatibility; do not claim asset/AP accounting or add balancing entries without accounting sign-off |
| Cancellation or receive reversals may overrun existing constraints | Baseline prohibits cancelling received/partial-received POs and does not implement purchase returns |

## 15. QA acceptance gate

Phase 8 is ready for implementation only after approval. Before implementation completion, the implementation agent must produce:

- Complete backend test suite with zero failures
- Frontend production build passing
- No migration or schema change during planning; the approved receipt-event migration may be added only during implementation approval
- Partial receive and stock/ledger reconciliation demonstrated
- Receive replay, key-mismatch, cross-PO key reuse, response replay, and atomic rollback demonstrated
- Supplier/PO tenant-isolation tests passing
- Supplier payout and expense atomicity passing
- Rollback tests passing
- 1440px, 768px, and 375px UI verification
- No unrelated module changes

## 16. Implementation readiness

**Readiness: Receipt replay design is finalized in the plan. It uses `purchase_receipt_events`, an `Idempotency-Key` header, canonical payload hashing, stored original responses, company-scoped uniqueness, and the existing purchase/item/product locks. Implementation is ready for review only after this planning pass; no migration or application code change is authorized by this planning document.**

The architecture review confirms that PRD scope, route mappings, existing tables, partial receiving columns, payment/XOR relationships, and seeded RBAC permissions are sufficient for Phase 8. Supplier and purchase backend/frontend modules do not currently exist, so this is not an extension of working code; it is a new module using established sales/inventory patterns.

Receipt replay is resolved as a database-backed baseline requirement, not as an accepted data-integrity risk. Transaction row locks prevent normal concurrent over-application, and the receipt-event unique key prevents independent retries from producing duplicate stock or ledger writes. The migration is the only schema change required specifically for replay-safe Phase 8 receiving.

Remaining open decisions outside this approved receipt scope are supplier-payment replay protection and purchase payout accounting classification. Payment status has a defined baseline derivation, but overdue status cannot be implemented without a due-date source.

No Phase 8 implementation, migration, destructive SQL, or data modification is part of this plan. Implementation should begin only after the replay-risk decision and the user explicitly approves it.
