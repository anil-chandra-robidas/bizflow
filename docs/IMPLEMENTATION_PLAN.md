# BizFlow ERP — Full-Stack Architecture & Implementation Plan

**Project:** BizFlow – Enterprise ERP Management System  
**Stack:** React.js + Vite, Tailwind CSS, Redux Toolkit, Axios, Recharts | Node.js + Express.js | PostgreSQL (`pg` native parameterized SQL — **no ORM**)  
**References:** [PRD.md](file:///D:/BizFlow/docs/PRD.md) | [DESIGN_AUDIT.md](file:///D:/BizFlow/docs/DESIGN_AUDIT.md) | [PAGE_MAPPING.md](file:///D:/BizFlow/docs/PAGE_MAPPING.md) | [COMPONENT_ANALYSIS.md](file:///D:/BizFlow/docs/COMPONENT_ANALYSIS.md)

---

## 1. System Architecture Overview

```text
React + Vite SPA (Tailwind CSS + Redux Toolkit + Recharts + Axios)
        │  HTTPS / JSON (Bearer JWT)
        ▼
Express.js REST API (/api/*)
  ├── Security & Parsing (helmet, cors, express.json, rate-limit)
  ├── Auth & RBAC Middleware (JWT verify + token_version + role_permissions)
  ├── Input Validation (express-validator)
  ├── Feature Modules (routes -> controllers -> services)
  └── Centralized Error Handler (AppError + PostgreSQL constraint mapping)
        │  Native Parameterized SQL ($1, $2, ...) via node-postgres (pg Pool)
        ▼
PostgreSQL Database (20 tables, CHECK constraints, partial unique indexes, ACID transactions)
```

---

## 2. PostgreSQL Database Design (20 Required Tables)

All 20 tables from [PRD.md](file:///D:/BizFlow/docs/PRD.md) Section 5 are modeled with:
- `BIGINT GENERATED ALWAYS AS IDENTITY` primary keys & strict `REFERENCES` foreign keys.
- `NUMERIC(14, 2)` for all monetary columns; `INTEGER` with `CHECK >= 0` for stock/quantities.
- `TIMESTAMPTZ` timestamps (`created_at`, `updated_at`) and soft-deletion (`deleted_at TIMESTAMPTZ`) on master/financial entities paired with **partial unique indexes** (`WHERE deleted_at IS NULL`).
- Multi-company scoping (`company_id`) across business tables.

### Table Groups & Relationships
1. **Tenancy & Security:**
   - `companies` (1) $\to$ (N) `users`, `categories`, `products`, `customers`, `suppliers`, `departments`, `employees`, `sales`, `purchases`, `inventory_transactions`, `payments`, `expenses`, `income`, `activity_logs`
   - `roles` (M) $\leftrightarrow$ (N) `permissions` via `role_permissions`; `roles` (1) $\to$ (N) `users`
   - `users` stores `token_version` (incremented on logout/password reset to revoke active JWTs) and `reset_token_hash` + `reset_token_expires_at` (for forgot/reset password).
2. **Catalog & Inventory:**
   - `categories` (1) $\to$ (N) `products`
   - `products` (1) $\to$ (N) `inventory_transactions`
   - `products.stock_quantity CHECK (stock_quantity >= 0)` guarantees negative stock is impossible even under concurrency.
3. **CRM & SRM:**
   - `customers` (1) $\to$ (N) `sales`
   - `suppliers` (1) $\to$ (N) `purchases`
4. **Order Processing (ACID Transactions):**
   - `sales` (1) $\to$ (N) `sale_items` $\leftarrow$ (1) `products`
   - `purchases` (1) $\to$ (N) `purchase_items` $\leftarrow$ (1) `products`
5. **HR:**
   - `departments` (1) $\to$ (N) `employees` (with optional 1:1 link to `users.id`)
6. **Finance & Audit:**
   - `payments` links XOR to `sale_id` (`sale_receipt`) or `purchase_id` (`purchase_payout`) enforced by a `CHECK` constraint.
   - `income` and `expenses` track operating revenue/costs and optional `payment_id` references.
   - `activity_logs` records all critical mutations (`sale.created`, `purchase.received`, `inventory.adjusted`, etc.).

---

## 3. Critical Transactional Workflows (Native SQL)

### 3.1 Sales Creation (`POST /api/sales`)
Executed inside `withTransaction(async (client) => { ... })`:
1. Sort requested `product_id`s ascending and execute `SELECT id, selling_price, stock_quantity FROM products WHERE id = ANY($1) AND company_id = $2 AND deleted_at IS NULL ORDER BY id FOR UPDATE` (deadlock-safe row locking).
2. Verify every product exists, is active, and `stock_quantity >= item.quantity`. Reject with HTTP `409` if insufficient.
3. Compute line totals, subtotal, discount, tax (`tax_rate`), and `grand_total` server-side.
4. Insert into `sales` (generating `INV-YYYY-XXXX`) and `sale_items`.
5. Decrement `products.stock_quantity` and insert `inventory_transactions` (`transaction_type = 'sale_out'`).
6. If `paid_amount > 0`, insert into `payments` (`sale_receipt`) and `income` (`sales_revenue`).
7. Insert audit row into `activity_logs`.

### 3.2 Purchase Order Creation & Stock Receipt
- **`POST /api/purchases`:** Inserts `purchases` (`purchase_status = 'ordered'` or `'received'`) and `purchase_items`. If created directly as `'received'`, executes stock increment in the same transaction.
- **`PATCH /api/purchases/:id/receive`:** Locks the PO row (`FOR UPDATE`), verifies `purchase_status = 'ordered'` (prevents double-receiving), updates `purchase_status = 'received'` & `received_at = NOW()`, locks products, increments `products.stock_quantity`, inserts `inventory_transactions` (`purchase_in`), and logs activity.

### 3.3 Manual Stock Adjustment (`POST /api/inventory/adjustments`)
Locks target product (`FOR UPDATE`), validates resulting `quantity_after >= 0`, updates `products.stock_quantity`, inserts `inventory_transactions` (`adjustment_in` or `adjustment_out`), and logs activity.

---

## 4. Folder Structure

### Backend (`D:\BizFlow\server`)
```text
server/
├── package.json
├── .env.example
├── src/
│   ├── app.js
│   ├── server.js
│   ├── config/env.js
│   ├── db/
│   │   ├── pool.js
│   │   ├── migrate.js
│   │   ├── seed.js
│   │   ├── migrations/001_initial_schema.sql
│   │   └── seeds/001_initial_data.sql
│   ├── middleware/
│   │   ├── auth.js
│   │   ├── authorize.js
│   │   ├── validate.js
│   │   └── errorHandler.js
│   ├── utils/
│   │   ├── AppError.js
│   │   ├── pagination.js
│   │   └── csvExport.js
│   └── modules/
│       ├── auth/
│       ├── dashboard/
│       ├── categories/
│       ├── products/
│       ├── inventory/
│       ├── customers/
│       ├── suppliers/
│       ├── sales/
│       ├── purchases/
│       ├── employees/
│       ├── departments/
│       ├── finance/
│       ├── reports/
│       └── settings/
└── tests/
```

### Frontend (`D:\BizFlow\client`)
```text
client/
├── package.json
├── index.html
├── tailwind.config.js          # Exact Stitch design tokens + @tailwindcss/forms
├── postcss.config.js
├── vite.config.js
└── src/
    ├── main.jsx
    ├── App.jsx
    ├── index.css               # Inter + JetBrains Mono + Material Symbols + @media print rules
    ├── app/
    │   ├── store.js
    │   └── router.jsx
    ├── api/
    │   ├── axiosClient.js
    │   └── *.api.js
    ├── components/
    │   ├── layout/             # AppShell, Sidebar, Topbar, AuthLayout
    │   ├── common/             # Button, StatCard, StatusBadge, DataTable, FilterBar, Pagination, Modal, ConfirmDialog, EmptyState, LoadingSpinner
    │   ├── forms/              # FormField, TextInput, SelectInput, PasswordInput, FileDropzone
    │   ├── charts/             # RevenueExpensesChart, BreakdownBars
    │   └── orders/             # LineItemsEditor
    ├── features/               # 14 module slices + 41-page React screens
    ├── hooks/                  # useAuth, useDebounce
    └── utils/                  # formatters.js, downloadCsv.js
```

---

## 5. Phase-by-Phase Implementation Plan

### Phase 1: Foundation, Design Tokens & PostgreSQL Schema
- **Backend:** Initialize `server/`, configure `pg` connection pool + `withTransaction`, write `001_initial_schema.sql` (all 20 tables, constraints, indexes) and `001_initial_data.sql` (4 roles, permission matrix, demo company, Super Admin + demo operational data), build migration & seed scripts.
- **Frontend:** Initialize `client/` with Vite + React + Tailwind CSS (configured with exact Stitch tokens from `bizflow_enterprise_erp_design_system.md`), `@tailwindcss/forms`, Redux Toolkit, React Router, Axios, Recharts, fonts (`Inter`, `JetBrains Mono`), and `Material Symbols Outlined`.
- **Gate:** Database migrations & seeds execute cleanly; `AppShell` and `AuthLayout` match Stitch proportions (`w-64`, `h-[72px]`, `#111827`, `#F8FAFC`, `#4F46E5`).

### Phase 2: Authentication, RBAC, User Management & Settings (`a1`–`a4`, `n1`, `n2`, `o1`, `o2`)
- **Backend:** `auth` routes (`/register`, `/login`, `/logout`, `/me`, `/forgot-password`, `/reset-password`), `settings` & `users`/`roles` routes (`/api/users`, `/api/roles`, `/api/permissions`, `/api/settings/company`, `/api/settings/profile`).
- **Frontend:** Build `LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `UserManagementPage`, `RolesPermissionsPage`, `GeneralSettingsPage`, and `BillingSubscriptionPage`, plus `ProtectedRoute` and `PermissionRoute`.
- **Gate:** Auth integration tests pass; RBAC blocks unauthorized actions across roles.

### Phase 3: Catalog, Inventory, Customers & Suppliers (`c1`–`c4`, `d1`, `e1`–`e3`, `f1`–`f3`, `g1`, `g2`)
- **Backend:** Implement `categories`, `products`, `inventory` (overview, ledger, transactional adjustments), `customers` (with order history & balance calculation), and `suppliers` (with purchase history & payable calculation).
- **Frontend:** Build all 13 pages (`c1`–`g2`) + Add/Edit Supplier modal/form and reusable `DataTable`, `FilterBar`, `Pagination`, and `ConfirmDialog`.
- **Gate:** Product/category CRUD, negative-stock protection, and inventory transaction logging verified.

### Phase 4: Transactional Sales, Invoices & Purchases (`h1`–`h5`, `i1`–`i4`)
- **Backend:** Implement `sales` (atomic stock lock + deduction + tax/discount + payment + invoice endpoint + status/cancellation reversal) and `purchases` (PO create + atomic `receive` transition + supplier payments).
- **Frontend:** Build `SalesOverviewPage`, `SalesListPage`, `CreateSalePage`, `SaleDetailsPage`, `InvoicePreviewPage` (with print support), `PurchaseOverviewPage`, `PurchaseOrdersPage`, `CreatePurchasePage`, and `PurchaseDetailsPage`.
- **Gate:** Insufficient-stock rollback tests, concurrent stock lock tests, and PO receive tests pass.

### Phase 5: HR, Finance, Dashboard Analytics & Reports (`b1`, `j1`–`j3`, `k1`–`k2`, `l1`–`l3`, `m1`–`m2`)
- **Backend:** Implement `employees`, `departments`, `finance` (`summary`, `transactions`, `income`, `expenses`), `dashboard` SQL aggregations, and `reports` (sales, inventory, finance, purchases, customers with date filtering and CSV export).
- **Frontend:** Build `DashboardPage` (with Recharts), Employee & Department pages (`j1`–`k2`), Finance pages (`l1`–`l3` + Record Expense / Income modals), and Reports Hub + interactive Report Detail views with CSV download (`m1`, `m2`).
- **Gate:** Dashboard numbers and reports match PostgreSQL source tables; CSV exports download valid data.

### Phase 6: Verification, Responsive QA & Deployment Readiness
- Run full backend test suite (auth, RBAC, CRUD, validation, sales/purchase transactions, inventory math).
- Run frontend production build (`vite build`) and verify responsive layouts (`375px` mobile, `768px` tablet, `1440px` desktop) across all 41 routes.
- Add deployment configs and `README.md` covering **Vercel** (frontend), **Render** (backend), and **Hosted PostgreSQL** setup.
