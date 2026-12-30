# BizFlow ERP — Phase 6 Implementation Plan

**Status:** Planning only  
**Selected module:** Customer Management (`F1`–`F3`)  
**Scope:** Planning document only; no application source, migration, seed, environment, or dependency changes are included.

## 1. Existing Project Status

The current project is a React/Vite frontend and Express/PostgreSQL backend using native `pg` parameterized SQL. There is no Prisma, Sequelize, or another ORM in the implemented application.

The following foundations are present and should be preserved:

- PostgreSQL tenant, RBAC, catalog, inventory, sales, purchase, finance, HR, and audit schema definitions.
- JWT authentication, company selection/switching, live membership validation, and permission middleware.
- Verified company context and tenant override rejection middleware.
- React Router application shell with sidebar, topbar, breadcrumbs, protected routes, and permission checks.
- Redux Toolkit slices for authentication, dashboard, categories, products, and inventory.
- Reusable common components including `PageHeader`, `DataTable`, `FilterBar`, `Pagination`, `StatusBadge`, `Modal`, `ConfirmDialog`, `EmptyState`, `LoadingSpinner`, `Skeleton`, and form fields.
- Native SQL backend modules organized as routes → controllers → services → repositories.
- Existing backend integration tests for authentication/RBAC and Phase 5 catalog/inventory behavior.

All **41 Google Stitch page exports** have been reviewed at a structure-level, and the design system, headings, and module boundaries were verified against `PAGE_MAPPING.md`.

### 1.1 Phase 6 Architecture Review

Phase 6 is ready for implementation **with the corrections in this document**. The plan remains scoped to:

- the existing `customers` table;
- four customer HTTP resources;
- the existing `sales` table for read-only summaries;
- the existing customer permissions;
- the existing React, Redux, Router, and shared-component conventions.

No additional table, column, enum constraint, index, migration, or seed change is required. The implementation is additive and replaces only the existing `/customers/*` placeholder route; it does not need to modify the auth, dashboard, product, category, or inventory modules.

### Review findings

1. **Stitch references are correct:** `f1._bizflow_customer_list/code.html`, `f2._bizflow_add_customer/code.html`, and `f3._bizflow_customer_details/code.html` correspond exactly to the Customer Directory, Add/Edit Customer, and Customer Details experiences.
2. **Customer CRUD field mapping is compatible:** every proposed input field exists in `customers` or is safely derived from `sales`.
3. **Status mapping is corrected:** the database supports only `active` and `inactive`; UI text “On Hold” must map to `inactive`, not be sent as a new database status.
4. **Duplicate-name validation is removed:** `customers.name` is not unique in the schema. Only active, non-null email values are case-insensitively unique per company.
5. **Balance semantics are corrected:** outstanding balances must use `grand_total - paid_amount`, exclude cancelled and refunded sales, and never expose stale or cross-tenant balances.
6. **RBAC is verified against seed data:** Admin/Super Admin include customer delete in the seeded permission model; Manager and Staff create/update/read but do not delete.
7. **Frontend route shape is compatible:** explicit customer routes should replace only the wildcard placeholder in `AppRouter.jsx`.
8. **Testing is sufficient only if the listed backend integration and frontend acceptance cases are executed before completion.**

## 2. Completed vs Pending Modules

| Module | Status | Evidence |
|---|---|---|
| Authentication and company selection | Completed | Auth routes, middleware, pages, slice, and tests |
| Dashboard | Completed | Dashboard route/API/pages/slice |
| Products | Completed | Product list, create/edit/detail, API, Redux, tests |
| Categories | Completed | Category management page/API/Redux/tests |
| Inventory | Completed | Overview, adjustment, low-stock pages/API/Redux/tests |
| Customers | **Pending — selected for Phase 6** | Only `/customers/*` placeholder route; no customer frontend feature or backend route/repository |
| Suppliers | Pending | Placeholder route only |
| Sales | Pending | Placeholder route only; database schema and seed data exist |
| Purchases | Pending | Placeholder route only; database schema exists |
| Employees | Pending | Placeholder route only |
| Departments | Pending | Placeholder route only |
| Finance | Pending | Placeholder route only |
| Reports | Pending | Placeholder route only |
| User management | Pending | Placeholder route only |
| Roles and permissions | Pending | Placeholder route only |
| Settings | Pending | Placeholder route only |
| Billing/subscription | Pending | Placeholder route only |

No customer frontend files, customer backend routes/services/repositories/validators, or customer API tests exist in the current implementation. Existing seed data includes customers and customer permission codes, but seed presence is not an implementation.

## 3. Selected Phase 6 Module and Reasoning

**Module: Customer Management**

Phase 6 should implement the Customer Directory and its add/edit/detail experiences:

- `f1._bizflow_customer_list`
- `f2._bizflow_add_customer`
- `f3._bizflow_customer_details`

This is the next logical unfinished module because:

1. It follows the completed Products, Categories, and Inventory modules in the original ERP sequence.
2. It is the next CRM module after inventory in `PAGE_MAPPING.md`.
3. The `customers` table and composite tenant relationships are already in the approved schema.
4. Customer permissions are already seeded in the RBAC catalog.
5. Dashboard search already includes customer lookup support and references customer records.
6. Customer accounts are a prerequisite dependency for the next transactional module, Sales.

This module should **not** implement Sales, Supplier, or invoice creation. Any Sales data shown on the Customer Details page must be read-only and derived from existing `sales`/`sale_items` data.

## 4. Stitch Design References

### Relevant references

- `design-reference/f1._bizflow_customer_list/code.html`
- `design-reference/f2._bizflow_add_customer/code.html`
- `design-reference/f3._bizflow_customer_details/code.html`
- `design-reference/bizflow_enterprise_erp_design_system.md`

### Design requirements

- Preserve the fixed dark slate sidebar and sticky 72px topbar.
- Preserve the `#F8FAFC` workspace canvas and white `#FFFFFF` cards.
- Use indigo `#4F46E5` for primary actions and `#4338CA` on hover.
- Use `Inter` for UI text and `JetBrains Mono` for IDs only.
- Use 8px controls, 12px cards/tables, 24px page padding, and 4/8/16/24/32px spacing.
- Keep table borders, status pills, field borders, and shadow style consistent with existing Phase 5 screens.
- Preserve the Stitch Customer Directory terminology:
  - “Customer Directory”
  - “Add New Customer”
  - “Save Customer”
  - “Invoices & Payment History”
- Format currency with two decimals and tabular numeric alignment.
- Translate the Stitch “On Hold” account-status label to the existing database status `inactive`.

## 5. Detailed Frontend Implementation Plan

### 5.1 Routes

Replace the existing wildcard placeholder with explicit routes:

| Route | Page | Permission |
|---|---|---|
| `/customers` | `CustomerListPage` | `customers:read` |
| `/customers/new` | `CustomerFormPage` | `customers:create` |
| `/customers/:id/edit` | `CustomerFormPage` | `customers:update` |
| `/customers/:id` | `CustomerDetailsPage` | `customers:read` |

The `/customers/:id/edit` route is required for the edit experience because the Stitch add/edit flow should share the form pattern. The current `PAGE_MAPPING.md` already defines this route as an extension of the add page.

Every route remains inside `AppShell` and uses `ProtectedRoute`, `requiredPermission`, and the existing tenant/session gate.

### 5.2 Files

Create under `client/src/features/customers/`:

```text
features/customers/
├── components/
│   └── CustomerForm.jsx
├── pages/
│   ├── CustomerListPage.jsx
│   ├── CustomerFormPage.jsx
│   └── CustomerDetailsPage.jsx
├── services/
│   └── customersApi.js
└── store/
    └── customersSlice.js
```

The form may use a shared `CustomerForm.jsx` component when it reduces duplication; it should not introduce a separate design system.

### 5.3 Reusable components

Reuse:

- `PageHeader`
- `FilterBar`
- `DataTable`
- `Pagination`
- `StatusBadge`
- `FormField`
- `Button`
- `ConfirmDialog`
- `AlertBanner`
- `Modal` or inline form card
- `Skeleton`
- `EmptyState`
- `LoadingSpinner`

If a read-only sales summary table is needed on the details page, reuse `DataTable`; do not create a separate visual table system.

### 5.4 Customer list page

Implement `CustomerDirectory` with:

- Page title and subtitle.
- “Add Customer” action shown only with `customers:create`.
- Debounced text search across customer name, contact person, email, and phone.
- Filters for status (`all`, `active`, `inactive`).
- Sort options for name, email, order count, total spending, outstanding balance, and status.
- Paginated desktop table with these Stitch-aligned columns:
  - Customer
  - Email
  - Phone
  - Orders
  - Total Spending
  - Balance
  - Status
  - Actions
- Row “View” link to `/customers/:id`.
- Edit action where `customers:update`.
- Delete/archive action where `customers:delete`.
- Mobile card/list adaptation without hiding essential contact or balance information.

List total counts and balance values must come from SQL and remain tenant scoped.

The customer list’s operational status should be derived as:

- `inactive` when `customers.status = inactive`;
- `Balance Due` when `status = active` and outstanding balance is greater than zero;
- `Active` when `status = active` and outstanding balance is zero.

This derived badge is presentation-only. It must not alter or denormalize `customers.status`.

### 5.5 Customer form

Implement a two-column form card consistent with `f2`:

- Customer / Company Name
- Email Address
- Phone Number
- Contact Person
- Billing Address
- Shipping Address
- Tax Number
- Payment Terms
- Credit Limit
- Account Status
- Notes

Payment terms should use a select:

- `net_30`
- `net_15`
- `due_on_receipt`

The UI may display labels “Net 30”, “Net 15”, and “Due on Receipt” while sending the existing database values.

On add:

- Submit `POST /api/customers`.
- Navigate to `/customers/:id` after success.
- Show success banner or success feedback.

On edit:

- Fetch existing customer.
- Submit `PUT /api/customers/:id`.
- Preserve the ID and tenant context.
- Return to details or list after success.

Cancel must return to the previous customer view without mutating state.

### 5.6 Customer details page

Implement:

- Customer name and Active/Inactive status.
- Contact, email, phone, tax number, terms, and credit limit.
- Summary cards:
  - Total Orders
  - Total Spending
  - Outstanding Balance
- Read-only “Invoices & Payment History” table.
- Invoice number, sale date, grand total, and payment status.
- Edit action for `customers:update`.
- “New Sale Invoice” action only if Sales module permission and route exist; for Phase 6, leave this action disabled/hidden or link to the existing Sales placeholder only if UX approval is obtained. It should not pretend a sale API exists.
- Back/navigation to `/customers`.

When no sales exist, show an empty invoice-history state rather than invented zeros or placeholder invoices.

### 5.7 Redux state

Add `customers` reducer to `client/src/store/store.js`.

Suggested state shape:

```text
items
pagination
filters
selectedCustomer
recentSales
loadingList
loadingDetail
saving
deleting
error
bannerError
```

Suggested async thunks:

- `fetchCustomersThunk`
- `fetchCustomerDetailThunk`
- `createCustomerThunk`
- `updateCustomerThunk`
- `deleteCustomerThunk`

The slice must reset on logout and company switch, consistent with existing products/categories/inventory slices.

### 5.8 Form validation

Frontend validation should mirror backend validation:

- Name: required, 1–200 characters.
- Contact person: optional, maximum 150 characters.
- Email: optional, valid email format, maximum 255 characters.
- Phone: optional, maximum 50 characters.
- Billing address: optional text, maximum 1000 characters.
- Shipping address: optional text, maximum 1000 characters.
- Tax number: optional, maximum 100 characters.
- Payment terms: required enum `net_30`, `net_15`, or `due_on_receipt`.
- Credit limit: optional numeric, minimum 0, maximum matching `NUMERIC(14,2)`.
- Status: required enum `active` or `inactive`.
- Notes: optional text, maximum 2000 characters.
- Reject or ignore unexpected tenant fields such as `companyId`, `company_id`, and `x-company-id`; they must never be used by the customer form or Redux API payload.
- Trim string fields; normalize email to lowercase for duplicate/conflict checks.
- Inline field errors and a top-level submission/API error banner.
- Duplicate email must remain a clear conflict state rather than a generic save failure. Do not validate a duplicate customer name as a conflict because the database permits the same name for separate companies/accounts.

No frontend-only uniqueness decision is authoritative; the backend and database unique index remain authoritative.

### 5.9 States

- Initial list load: table skeleton.
- Detail load: summary/detail skeleton.
- Save/update: button pending state and disabled submit controls.
- Delete/archive: confirm dialog and deleting state.
- Empty list: “No customers found” with search/filter guidance.
- Filtered zero results: “No customers match your filters.”
- Empty customer sales history: “No invoices or payments found.”
- API 401/403: existing auth/access behavior.
- API 404: record not found state and return link.
- API 409: duplicate active email conflict inline or banner.
- Network/server error: retryable `AlertBanner`.
- Success: concise success banner and refreshed Redux/list state.

## 6. Detailed Backend Implementation Plan

### 6.1 Backend files

Create:

```text
server/src/
├── routes/customer.routes.js
├── controllers/customer.controller.js
├── services/customer.service.js
├── repositories/customer.repository.js
└── validators/customer.validator.js
```

Register `/api/customers` in `server/src/routes/index.js`.

Follow the existing category/product architecture:

```text
Express route
  → authenticate
  → requireActiveMembership
  → requireCompanyContext
  → rejectClientCompanyOverride
  → requirePermission
  → express-validator
  → controller
  → service
  → native pg repository
```

### 6.2 Service behavior

- Derive `companyId` only from `req.companyId`, never from request body/query/header.
- Use pagination helpers and existing response conventions.
- Use transactions for create, update, and soft-delete mutations.
- Insert `activity_logs` for create, update, and delete/archive actions.
- Map database values into stable API DTO fields.
- Return `404` for a customer belonging to no active tenant record.
- Use `409` for active duplicate email conflicts.
- Prevent hard deletion when the customer is referenced by sales. Use soft deletion regardless; if sales exist, set `deleted_at` and `status = inactive` rather than attempting hard deletion.
- A customer with no sales may still be archived consistently with existing master-data behavior.

### 6.3 Repository behavior

Use native parameterized SQL only.

List query requirements:

- Always include `c.company_id = $companyId`.
- Always include `c.deleted_at IS NULL`.
- Filter by search and status.
- Join active sales using both `s.customer_id = c.id AND s.company_id = c.company_id`.
- Return:
  - `order_count`
  - `total_spent` (`SUM(s.grand_total)` for non-cancelled, non-refunded sales)
  - `outstanding_balance` (`SUM(GREATEST(s.grand_total - s.paid_amount, 0))` for non-cancelled, non-refunded sales)
- Exclude cancelled and refunded sales from completed-spending/balance aggregation.
- Use `GREATEST(grand_total - paid_amount, 0)` instead of trusting `grand_total` or `paid_amount` in the application.
- Aggregate sales in a pre-aggregated subquery or lateral join rather than joining raw `sales` and `sale_items`, preventing line-item/cardinality multiplication.
- Use `COUNT(*) OVER()` or a separate count query for pagination metadata.
- Support indexed sorting and a maximum page limit of 200.
- Implement search with `ILIKE` parameter values over `name`, `contact_person`, `email`, and `phone`.
- Keep sort columns in an explicit allowlist. Do not concatenate search text or an unsanitized direction into SQL.

Detail query requirements:

- Fetch active customer only for `(id, companyId)`.
- Return recent sales with invoice number, date, grand total, paid amount, payment status, and order status.
- Calculate summary values from tenant-scoped sales.
- Add `FOR UPDATE` only inside mutation transactions.

Create/update conflict query requirements:

- Check active duplicate email case-insensitively.
- Exclude the current ID on update.
- Let PostgreSQL unique constraints provide a final race-safe conflict guard.
- Map unique violations to `409`.

The authoritative aggregate SQL contract is:

- `order_count`: count of sales with `sales.deleted_at IS NULL`, `order_status <> 'cancelled'`, and `payment_status <> 'refunded'`;
- `total_spent`: `SUM(grand_total)` for that same non-cancelled, non-refunded sales set;
- `outstanding_balance`: `SUM(GREATEST(grand_total - paid_amount, 0))` for that same set.

The same formulas must be used for the list and detail responses. The customer detail recent-sales query must remain separately bounded and ordered by `sale_date DESC, id DESC`. If a future payments/refunds model requires finer refund logic, that schema change and calculation must be separately reviewed; Phase 6 must not infer or mutate balances.

## 7. Database Impact Assessment

**No database schema change is planned.**

The existing `customers` table already contains all required master fields:

- `id`
- `company_id`
- `name`
- `contact_person`
- `email`
- `phone`
- `billing_address`
- `shipping_address`
- `tax_number`
- `payment_terms`
- `credit_limit`
- `status`
- `notes`
- `created_at`
- `updated_at`
- `deleted_at`

Relevant relationships:

- `companies (1) → customers (N)`
- `customers (1) → sales (N)`
- `sales (1) → sale_items (N)`
- `payments` may settle sales
- Customer detail aggregates derive balances from `sales.grand_total` and `sales.paid_amount`

Existing indexes support the required operations:

- `(company_id, LOWER(name))` active customers
- `(company_id, status)` active customers
- `(company_id, LOWER(email))` active customers
- `(company_id, customer_id)` sales

No migration or seed change is required for this module. Approval must be obtained before any proposed new table, column, index, or constraint is added.

## 8. API Endpoint Specifications

All endpoints require authentication and active verified membership unless explicitly noted.

### `GET /api/customers`

Permission: `customers:read`

Query parameters:

- `search`
- `status=all|active|inactive`
- `sortBy=name|email|orderCount|totalSpent|outstandingBalance|status|createdAt`
- `sortOrder=asc|desc`
- `page`
- `limit`

Validate with:

- `search` string, trimmed, maximum 100 characters;
- `status` enum `all|active|inactive`;
- `sortBy` allowlist `name|email|orderCount|totalSpent|outstandingBalance|status|createdAt`;
- `sortOrder` enum `asc|desc`;
- `page` integer >= 1;
- `limit` integer 1–200.

Response:

```json
{
  "success": true,
  "data": {
    "customers": [],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 0,
      "totalPages": 0
    }
  }
}
```

### `GET /api/customers/:id`

Permission: `customers:read`

Response should include:

- Customer fields
- `orderCount`
- `totalSpent`
- `outstandingBalance`
- `recentSales`
- `creditAvailable` must be omitted unless separately specified: it is not stored as a customer balance field and would require a clear approved formula

The response should map only existing customer fields and approved derived sales aggregates. A typical customer DTO should use `id`, `companyId`, `name`, `contactPerson`, `email`, `phone`, `billingAddress`, `shippingAddress`, `taxNumber`, `paymentTerms`, `creditLimit`, `status`, `notes`, `createdAt`, and `updatedAt`. `companyId` is returned for client identification but is never accepted as a mutation source.

### `POST /api/customers`

Permission: `customers:create`

Input fields:

- `name`
- `contactPerson`
- `email`
- `phone`
- `billingAddress`
- `shippingAddress`
- `taxNumber`
- `paymentTerms`
- `creditLimit`
- `status`
- `notes`

Success: `201`

Error cases:

- `400` validation
- `409` duplicate email
- `403` insufficient permission

### `PUT /api/customers/:id`

Permission: `customers:update`

Uses the same body contract as create, with status and payment terms included.

Success: `200`

Error cases:

- `400` validation
- `404` missing/foreign tenant record
- `409` duplicate email
- `403` insufficient permission

Create and update payload validation must require at least:

- `name` string, 1–200 characters;
- optional `contactPerson` string, <= 150;
- optional `email` string, valid format, <= 255;
- optional `phone` string, <= 50;
- optional `billingAddress`/`shippingAddress` text, <= 1000;
- optional `taxNumber` string, <= 100;
- `paymentTerms` enum `net_30|net_15|due_on_receipt`;
- optional `creditLimit` numeric >= 0 and <= `999999999999.99`;
- `status` enum `active|inactive`;
- optional `notes` text, <= 2000.

The customer `paymentTerms` column has no PostgreSQL enum constraint, so API validation is mandatory and prevents unsupported UI values.

### `DELETE /api/customers/:id`

Permission: `customers:delete`

Behavior:

- Require the resource ID to exist in the active tenant.
- Soft-delete and set status to inactive.
- Return `200` with minimal archived customer data.
- `409` is not required solely because sales exist, because soft deletion preserves history.

Potential future endpoint:

- `GET /api/customers/:id/sales` should not be added in Phase 6 unless the Sales module requires a separate paginated history endpoint. The Phase 6 details response can include a bounded recent-sales list.

## 9. Security and Tenant Isolation Considerations

- Never trust `companyId`, `company_id`, or tenant headers from request input.
- Derive tenant context from the JWT and live company membership in `requireCompanyContext`.
- Apply `rejectClientCompanyOverride` to every customer route.
- Use `authenticate`, `requireActiveMembership`, `requireCompanyContext`, and `rejectClientCompanyOverride` on the entire customer router, exactly as the existing product/category/inventory routers do.
- Validate `:id` as a positive integer in customer route validators.
- Include `company_id = $N` in every customer list/detail/mutation query.
- Include the tenant in all conflict checks.
- Use composite `(id, company_id)` checks for detail and mutation operations.
- Lock a customer row with `FOR UPDATE` inside update/delete transactions; conflict checks and soft deletion should use the same transaction.
- Scope sales detail/list joins with both `sales.company_id = $companyId` and `(customer_id, company_id)`.
- Use the existing membership-to-actor relationship for activity logs where applicable.
- Do not expose customer records across company switches; reset the Redux customer state on switch/logout.
- All list/detail route resources must be permission gated in frontend and backend.
- For mutation routes, use `customers:create`, `customers:update`, and `customers:delete`.
- Staff may create/update customers according to seeded permissions, but should not get destructive behavior unless the permission matrix assigns `customers:delete`.
- Read-only roles should receive `403` for mutations.
- Preserve soft-delete history; do not hard-delete referenced sales histories.
- Parameterize every SQL condition, sorting input, search term, ID, and limit/offset value.
- Keep sorting columns in an explicit allowlist on the backend.
- Never interpolate the search term or sort direction.
- Audit customer create/update/archive actions with IP and user-agent metadata.
- Return 404 for cross-tenant IDs to avoid leaking whether an ID exists in another tenant.

### 9.1 Verified RBAC matrix

| Role | Read | Create | Update | Delete/archive |
|---|---:|---:|---:|---:|
| Super Admin | Yes | Yes | Yes | Yes |
| Admin | Yes | Yes | Yes | Yes |
| Manager | Yes | Yes | Yes | No |
| Staff | Yes | Yes | Yes | No |
| Custom role | Only granted codes | Only `customers:create` | Only `customers:update` | Only `customers:delete` |

The Super Admin/Admin delete behavior comes from their existing seed role assignment, not an implied frontend role check. Custom roles must receive only explicit `role_permissions` grants.

## 10. Testing Strategy

### 10.1 Backend integration tests

Add to `server/tests/` and extend the existing test server pattern:

- Unauthenticated list/detail/create/update/delete calls return `401`.
- Cross-company customer ID reads return `404` or a non-leaking tenant denial.
- Request body/query/header `companyId` override attempts are rejected.
- Super Admin/Admin can read/create/update/archive according to the role matrix.
- Staff can create/update/read if assigned in the seed.
- Delete denied for a role without `customers:delete`.
- Create customer succeeds and writes a tenant-scoped row.
- Create requires name and validates field lengths/enums.
- Duplicate email in the same tenant returns `409`.
- The same email may exist in a different tenant.
- Update changes fields and writes audit log data.
- Update conflict excludes the current customer ID.
- Soft delete sets `deleted_at` and `inactive`.
- Customer with existing sales remains readable historically and is not hard deleted.
- List search matches name, contact, email, and phone.
- Status filter and sort order work.
- Pagination total and page boundaries are correct.
- Detail aggregates order count, total spending, and outstanding balance only for the active tenant.
- Cancelled sales do not count as completed spending or outstanding balance.
- Recent sales do not leak sales from another tenant.
- Invalid IDs return `400` or `404` according to existing conventions.
- Create/update/delete customer mutations use a rollback transaction test that confirms no partial customer or audit log changes on failure.
- Email uniqueness is tested as:
  - duplicate active email within the same company: `409`;
  - duplicate active email across two companies: allowed;
  - reusing an archived customer email after `deleted_at`: allowed;
  - same current customer email on update: allowed.
- Customer detail totals are tested with zero-sales, paid, partial, overdue, cancelled, and refunded fixtures.
- List/detail aggregate tests run without cross-company sales and without `sale_items`-line-item multiplication.
- Mutating an inactive or soft-deleted customer follows the same `404` convention as other missing tenant records.
- Every customer mutation writes `activity_logs` with `entityType = 'customer'` and the verified membership user ID.

### 10.2 Frontend verification

No frontend test runner is currently configured. A future implementation may add focused Vitest/React Testing Library dependencies only if approved.

Until then, verify with:

- Vite production build.
- Route navigation for list/add/edit/detail.
- Permission-denied routes.
- Search debounce and filter reset behavior.
- Pagination boundaries.
- Inline validation and duplicate email/server conflict handling.
- Create/edit success navigation.
- Delete confirmation and cancel behavior.
- Empty list/detail/sales-history states.
- Logout and company-switch Redux reset.
- Mobile, tablet, and desktop layouts.

No frontend test framework exists in the current project. The implementation gate may use existing browser/manual verification and the Vite build, but it should add focused React Testing Library coverage **only if a test dependency is approved**. If added, the minimum component cases are:

- list loading, empty, filtered-empty, error, pagination, and delete-confirm states;
- form required/length/email/credit-limit validation;
- create success and create conflict paths;
- edit initial-load, update success, and 404 paths;
- detail loading, empty sales history, aggregate display, and edit-permission action;
- route guards for `customers:read`, `customers:create`, `customers:update`, and `customers:delete`;
- Redux reset after logout and company switch.

### 10.3 Manual acceptance checks

- Add a customer and verify it appears only in the active company.
- Edit the customer and verify the detail page reflects the update.
- Archive the customer and verify it disappears from active lists.
- Switch company and verify no previous-company customer is visible.
- Test direct URL access to a customer ID from another tenant.
- Verify the customer list and detail match the approved Stitch layout and existing design system.

## 11. Implementation Sequence

1. Add `customer.routes.js` and register `/api/customers`.
2. Add customer request validation.
3. Implement list/detail/create/update/archive repository queries with tenant filtering.
4. Implement service mapping, conflict handling, soft deletion, and activity logs.
5. Implement customer controller/route middleware and verify API behavior.
6. Add backend integration tests in an isolated test company.
7. Add `customersApi.js` and `customersSlice.js`.
8. Register the Redux customer reducer.
9. Replace `/customers/*` placeholder routes with explicit customer routes.
10. Implement `CustomerListPage`.
11. Implement shared `CustomerForm` and create/edit page.
12. Implement `CustomerDetailsPage` with SQL-derived summaries and recent sales.
13. Run targeted backend tests and the frontend production build.
14. Complete responsive/permission/manual acceptance checks.
15. Run regression checks for auth, dashboard, products, and inventory before declaring Phase 6 complete.

## 12. Risks and Dependencies

| Risk or dependency | Mitigation |
|---|---|
| Sales module is not yet implemented, but customer detail is supposed to show history | Derive read-only summaries from the existing `sales` schema and seed data; do not build sales actions or a sale-creation endpoint in Phase 6 |
| “Balance Due” and status can drift from live sales | Calculate outstanding balance in SQL from `grand_total - paid_amount`; do not add an extra mutable balance column |
| Duplicate emails across tenants may be confused | Database uniqueness is tenant-scoped `(company_id, LOWER(email))`, while login remains globally unique by user identity |
| Soft deletion of customer may break historical sales | Use `RESTRICT`/soft-delete and preserve sales FKs |
| Permission matrix differs from UI assumptions | Use seeded permission codes and hide actions by `hasPermission`; verify backend independently |
| Frontend test tooling is absent | Use existing Node integration tests and production build; add a test framework only if explicitly approved |
| Large customer datasets could cause expensive list aggregates | Existing sales indexes plus paginated SQL and bounded recent-sales detail query; consider dedicated aggregate indexes only after measured need |
| Invalid sorting/sort state | Maintain explicit allowlists in repository and validator |
| Cross-company mutation | Apply middleware and composite ID/company checks in every mutation |
| Design mismatch | Use existing common components and Stitch customer references, with no new visual system |
| Refunded or cancelled sales could inflate totals | Use the exact aggregate contract in this plan and exclude both statuses |
| Customer status could be confused with account balance | Keep `customers.status` separate; derive the Stitch “Balance Due” visual state only in the frontend |
| Duplicate or stale detail calculations | Use pre-aggregated SQL and test against seed and isolated fixtures |

## 13. Database and Migration Constraints

No migration or seed execution is planned or required for the customer module because the table and permissions already exist.

Before implementation:

- Confirm that the existing migration/seed state has been applied.
- Confirm seeded customer permissions match all intended roles.
- Do not add or alter schema without explicit approval and a documented migration reason.

## 14. Completion Gate

Phase 6 should be considered complete only when:

- All three customer pages replace placeholders.
- Customer CRUD/archive APIs pass tenant, RBAC, validation, and SQL aggregate tests.
- Cross-company access attempts are denied.
- Existing Products/Categories/Inventory/Dashboard behavior remains unchanged.
- Frontend build succeeds.
- Desktop/mobile layouts match existing BizFlow patterns and Stitch customer pages.
- No database schema change or package installation is required outside the approved implementation scope.
- Auth, dashboard, products, categories, and inventory targeted smoke/regression tests show no behavior regression.

## 15. Implementation Readiness Decision

**Ready for implementation after approval, with no schema decision outstanding.**

Required implementation boundaries:

- no migration or seed change;
- no ORM or extra database dependency;
- no Sales creation/update endpoint;
- no cross-module refactor;
- no frontend test dependency unless separately approved;
- no hard deletion of customer or historical sales data.

## Concise Summary

**Phase 6 should be Customer Management.** It implements the three Stitch customer pages, customer Redux state, native-`pg` CRUD/archive APIs, read-only sales summaries, RBAC, and tenant isolation without schema changes.

**STOP — wait for approval before implementing Phase 6.**
