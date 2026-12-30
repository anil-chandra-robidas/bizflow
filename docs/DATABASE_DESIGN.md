# BizFlow ERP — PostgreSQL Database Design

**Phase:** 3 — Database Architecture & Schema Design  
**Database Engine:** PostgreSQL 14+ (`pg` driver, native parameterized SQL — **NO ORM**)  
**Schema Source:** [schema.sql](file:///D:/BizFlow/database/schema.sql)  
**Seed Script:** [seed.sql](file:///D:/BizFlow/database/seeds/seed.sql)  
**PRD Reference:** [PRD.md](file:///D:/BizFlow/docs/PRD.md)

---

## 1. Architectural Principles & Explicit Design Decisions

| Topic | Decision | Rationale |
|---|---|---|
| **Primary Keys** | `BIGINT GENERATED ALWAYS AS IDENTITY` | SQL-standard PostgreSQL identity columns; avoids `SERIAL` sequence permission quirks and supports enterprise scale. |
| **Monetary Types** | `NUMERIC(14, 2)` (rates: `NUMERIC(5, 2)`) | Exact fixed-point arithmetic without IEEE-754 floating-point rounding drift. |
| **Timestamps** | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` + `set_updated_at()` trigger | Timezone-safe UTC storage across multi-timezone companies; automatic `updated_at` maintenance on mutable tables. |
| **Soft Deletion** | `deleted_at TIMESTAMPTZ` on master & financial tables + partial unique indexes (`WHERE deleted_at IS NULL`) | Preserves invoice, PO, ledger, and audit history while allowing SKUs, codes, or emails of soft-deleted records to be reused cleanly. |
| **Multi-Company Isolation** | `company_id` on all tenant-owned tables + `company_memberships` + composite `(id, company_id)` / `(user_id, company_id)` FKs | Supports users belonging to multiple companies with distinct company-scoped roles while preventing cross-tenant references at the PostgreSQL constraint layer. |
| **User Email Uniqueness** | Globally unique `LOWER(email)` for active `users` (`WHERE deleted_at IS NULL`) | Login UI (`a1._bizflow_login`) authenticates via email + password without a company selector; memberships are resolved post-login. |
| **Company-Scoped Roles** | `roles.company_id NOT NULL` | Allows each company to customize its RBAC permission matrix (`n2._bizflow_roles_permissions`) without mutating other companies' roles; default roles are cloned on company registration. |
| **Authoritative Stock** | `products.stock_quantity` (`CHECK >= 0`) synchronized inside `BEGIN...COMMIT` transactions with `inventory_transactions` | Prevents negative stock under concurrent checkouts while preserving an immutable movement ledger. |
| **Document Snapshots** | `sale_items` and `purchase_items` snapshot `product_name` and `sku` | Renaming or discontinuing a product never alters historical printed invoices or purchase orders. |
| **Derived Balances & Ledger** | Customer receivables, supplier payables, General Ledger, and P&L are computed via SQL queries/views | Eliminates stale denormalized balance counters; `payments`, `income`, and `expenses` remain the single source of truth. |
| **Table Count Discipline** | **21 V1 tables** (20 PRD tables + `company_memberships`) | Cleanly enables multi-company user memberships without inventing extra V1 modules (`warehouses` stored as `warehouse_location`; subscription state on `companies`). |

---

## 2. Business Module & Normalization Analysis (1NF → 3NF)

All 21 tables satisfy **Third Normal Form (3NF)**:
- **1NF:** All columns hold atomic scalar values (with `companies.notification_preferences` and `activity_logs.old_values`/`new_values` intentionally using `JSONB` for extensible metadata/audit diffs). Repeating groups (line items, permissions) are separated into `sale_items`, `purchase_items`, and `role_permissions`.
- **2NF:** Every non-key column depends on the whole primary key (including composite-key junction `role_permissions(role_id, permission_id)` and `company_memberships` keyed by `id` with unique `(user_id, company_id)`).
- **3NF:** Transitive dependencies are eliminated—e.g., `products` stores `category_id` rather than category name/code; `employees` stores `department_id` rather than department name/location; `company_memberships` stores `role_id` per `(user_id, company_id)` rather than duplicating roles on `users`.
- **Intentional Controlled Redundancies (Documented):**
  1. `sale_items.product_name` / `sku` and `purchase_items.product_name` / `sku`: Immutable point-in-time invoice/PO snapshots for accounting accuracy.
  2. `products.stock_quantity`: Cached authoritative stock balance synchronized atomically with `inventory_transactions` using `SELECT ... FOR UPDATE` row locks.
  3. `sales.paid_amount` / `purchases.paid_amount`: Cached payment totals updated transactionally alongside `payments` inserts and bounded by `CHECK (paid_amount <= grand_total)`.

---

## 3. Complete Table Specifications (21 Tables)

### 3.1 Multi-Company Tenancy & RBAC

#### 1. `companies`
Tenant root storing organization profile, localization, tax defaults, notification settings, and subscription state.
- **PK:** `id`
- **Unique:** `uq_companies_slug_active` (`LOWER(slug) WHERE deleted_at IS NULL`)
- **Key Columns:** `name`, `slug`, `legal_name`, `tax_id`, `email`, `phone`, `address`, `logo_url`, `currency_code` (`CHAR(3)`), `default_tax_rate` (`0..100`), `timezone`, `fiscal_year_start_month` (`1..12`), `subscription_plan` (`starter | growth | enterprise`), `subscription_status` (`trial | active | past_due | cancelled`), `notification_preferences` (`JSONB`), `is_active`, `deleted_at`.

#### 2. `roles`
Company-scoped RBAC roles (`Super Admin`, `Admin`, `Manager`, `Staff`, and custom roles).
- **PK:** `id`
- **FK:** `company_id -> companies(id)` (`ON DELETE RESTRICT`)
- **Unique:** `(id, company_id)`, `(company_id, slug)`, `(company_id, name)`
- **Key Columns:** `name`, `slug`, `description`, `is_system`.

#### 3. `permissions`
Global catalog of granular `module:action` capabilities aligned with `PAGE_MAPPING.md` and `n2._bizflow_roles_permissions`.
- **PK:** `id`
- **Unique:** `code`, `(module, action)`
- **Key Columns:** `code` (e.g. `sales:create`), `module`, `action`, `description`.

#### 4. `role_permissions`
Many-to-many junction assigning permissions to roles.
- **PK:** `(role_id, permission_id)`
- **FKs:** `role_id -> roles(id)` (`ON DELETE CASCADE`), `permission_id -> permissions(id)` (`ON DELETE CASCADE`).

#### 5. `users`
Global ERP user identity and authentication credentials with bcrypt password hashes, JWT session revocation (`token_version`), 2FA state, and password reset tokens. Company and role assignments live in `company_memberships`.
- **PK:** `id`
- **Unique:** `uq_users_email_active` (`LOWER(email) WHERE deleted_at IS NULL`)
- **Key Columns:** `full_name`, `email`, `password_hash`, `phone`, `avatar_url`, `status` (`active | suspended`), `two_factor_enabled`, `token_version`, `reset_token_hash`, `reset_token_expires_at`, `last_login_at`, `deleted_at`.

#### 6. `company_memberships`
Many-to-many user-to-company membership table assigning each user a company-scoped `role_id` and per-company membership `status`.
- **PK:** `id`
- **FKs:** `user_id -> users(id)` (`ON DELETE RESTRICT`), `company_id -> companies(id)` (`ON DELETE RESTRICT`), `(role_id, company_id) -> roles(id, company_id)` (`ON DELETE RESTRICT`)
- **Unique:** `uq_company_memberships_user_company` (`(user_id, company_id)`)
- **Key Columns:** `user_id`, `company_id`, `role_id`, `status` (`invited | active | suspended`), `created_at`, `updated_at`.

---

### 3.2 Catalog & Inventory

#### 7. `categories`
Product classifications per company.
- **PK:** `id`
- **FK:** `company_id -> companies(id)`
- **Unique:** `(company_id, LOWER(name))` active, `(company_id, UPPER(code))` active, `(id, company_id)`
- **Key Columns:** `name`, `code`, `description`, `status` (`active | inactive`), `deleted_at`.

#### 8. `products`
Master SKU catalog with pricing, reorder threshold, and non-negative current stock.
- **PK:** `id`
- **FKs:** `company_id -> companies(id)`, `category_id -> categories(id)` (`ON DELETE RESTRICT`)
- **Unique:** `(company_id, UPPER(sku))` active, `(id, company_id)`
- **Constraints:** `purchase_price >= 0`, `selling_price >= 0`, `stock_quantity >= 0`, `min_stock_level >= 0`, `status IN ('active', 'inactive', 'discontinued')`.

---

### 3.3 CRM & SRM

#### 9. `customers`
Customer directory with billing/shipping info, payment terms, and credit limit.
- **PK:** `id`
- **FK:** `company_id -> companies(id)`
- **Unique:** `(company_id, LOWER(email))` active when non-null, `(id, company_id)`
- **Key Columns:** `name`, `contact_person`, `email`, `phone`, `billing_address`, `shipping_address`, `tax_number`, `payment_terms`, `credit_limit >= 0`, `status` (`active | inactive`), `notes`, `deleted_at`.

#### 10. `suppliers`
Vendor directory for procurement.
- **PK:** `id`
- **FK:** `company_id -> companies(id)`
- **Unique:** `(company_id, LOWER(email))` active when non-null, `(id, company_id)`
- **Key Columns:** `company_name`, `contact_person`, `email`, `phone`, `address`, `tax_number`, `payment_terms`, `status` (`active | inactive`), `notes`, `deleted_at`.

---

### 3.4 Human Resources

#### 11. `departments`
Organizational units with optional department manager (`employees.id`).
- **PK:** `id`
- **FKs:** `company_id -> companies(id)`, `manager_employee_id -> employees(id)` (`ON DELETE SET NULL`, added via deferred `ALTER TABLE`)
- **Unique:** `(company_id, LOWER(name))` active, `(company_id, UPPER(code))` active when non-null, `(id, company_id)`
- **Key Columns:** `name`, `code`, `description`, `location`, `status` (`active | inactive`), `deleted_at`.

#### 12. `employees`
Staff directory supporting employee codes (`EMP-0104`), salary, hire date, status, and optional 1:1 link to a system login `users.id`.
- **PK:** `id`
- **FKs:** `company_id -> companies(id)`, `department_id -> departments(id)` (`ON DELETE SET NULL`), `user_id -> users(id)` (`ON DELETE SET NULL`)
- **Unique:** `(company_id, UPPER(employee_code))` active, `(company_id, LOWER(email))` active, `(company_id, user_id)` active when non-null, `(id, company_id)`
- **Constraints:** `salary >= 0`, `employment_type IN ('full_time', 'part_time', 'contract', 'intern')`, `status IN ('active', 'on_leave', 'inactive', 'terminated')`.

---

### 3.5 Sales & Purchase Workflows

#### 13. `sales`
Sales orders and customer invoices.
- **PK:** `id`
- **FKs:** `(customer_id, company_id) -> customers(id, company_id)`, `(created_by, company_id) -> company_memberships(user_id, company_id)`
- **Unique:** `(company_id, UPPER(invoice_number))` active, `(id, company_id)`
- **Constraints:** Non-negative totals, `paid_amount <= grand_total`, `due_date IS NULL OR due_date >= sale_date`, `payment_status IN ('pending', 'partial', 'paid', 'overdue', 'refunded')`, `order_status IN ('draft', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled')`.

#### 14. `sale_items`
Line items belonging to a sales invoice.
- **PK:** `id`
- **FKs:** `(sale_id, company_id) -> sales(id, company_id)` (`ON DELETE CASCADE`), `(product_id, company_id) -> products(id, company_id)` (`ON DELETE RESTRICT`)
- **Constraints:** `quantity > 0`, `unit_price >= 0`, `discount_amount >= 0`, `line_total >= 0`.

#### 15. `purchases`
Purchase orders sent to suppliers.
- **PK:** `id`
- **FKs:** `(supplier_id, company_id) -> suppliers(id, company_id)`, `(created_by, company_id) -> company_memberships(user_id, company_id)`
- **Unique:** `(company_id, UPPER(po_number))` active, `(id, company_id)`
- **Constraints:** Non-negative totals, `paid_amount <= grand_total`, `expected_date IS NULL OR expected_date >= order_date`, `payment_status IN ('pending', 'partial', 'paid', 'overdue')`, `purchase_status IN ('draft', 'ordered', 'partial_received', 'received', 'cancelled')`.

#### 16. `purchase_items`
Line items belonging to a purchase order, tracking both ordered `quantity` and `received_quantity`.
- **PK:** `id`
- **FKs:** `(purchase_id, company_id) -> purchases(id, company_id)` (`ON DELETE CASCADE`), `(product_id, company_id) -> products(id, company_id)` (`ON DELETE RESTRICT`)
- **Constraints:** `quantity > 0`, `0 <= received_quantity <= quantity`, `unit_cost >= 0`, `line_total >= 0`.

---

### 3.6 Inventory Stock Tracking

#### 17. `inventory_transactions`
Immutable, append-only stock movement ledger ensuring complete traceability.
- **PK:** `id`
- **FKs:** `(product_id, company_id) -> products(id, company_id)`, `(created_by, company_id) -> company_memberships(user_id, company_id)`
- **Constraints:**
  - `transaction_type IN ('opening_stock', 'purchase_in', 'sale_out', 'sale_return', 'adjustment_in', 'adjustment_out', 'damage_out')`
  - `chk_inv_txn_sign`: Inbound types require `quantity_change > 0`; outbound types require `quantity_change < 0`.
  - `chk_inv_txn_math`: `quantity_after = quantity_before + quantity_change` and both `>= 0`.
  - `reference_type IN ('sale', 'purchase', 'manual_adjustment', 'opening_balance')`.

---

### 3.7 Payments & Finance

#### 18. `payments`
Payment settlement ledger for customer receipts (`sale_receipt`), customer refunds (`sale_refund`), and supplier payouts (`purchase_payout`).
- **PK:** `id`
- **FKs:** `sale_id -> sales(id)`, `purchase_id -> purchases(id)`, `(recorded_by, company_id) -> company_memberships(user_id, company_id)`
- **Unique:** `(id, company_id)`, `(company_id, payment_number)`
- **Constraints:** `amount > 0`, `chk_payments_target_xor` enforces that `sale_receipt`/`sale_refund` link exclusively to `sale_id`, and `purchase_payout` links exclusively to `purchase_id`.

#### 19. `expenses`
Operating expenses (Rent, Payroll, Utilities, Software) and linked supplier purchase payouts.
- **PK:** `id`
- **FKs:** `supplier_id -> suppliers(id)` (`ON DELETE SET NULL`), `payment_id -> payments(id)` (`ON DELETE SET NULL`), `(recorded_by, company_id) -> company_memberships(user_id, company_id)`
- **Unique:** `(company_id, UPPER(expense_number))` active
- **Constraints:** `amount > 0`, `payment_method IN ('cash', 'card', 'bank_transfer', 'check', 'online')`, `status IN ('pending', 'paid', 'cancelled')`.

#### 20. `income`
Operating revenues (Sales Revenue, Service Fees, Other Income) and linked sale receipts.
- **PK:** `id`
- **FKs:** `sale_id -> sales(id)` (`ON DELETE SET NULL`), `payment_id -> payments(id)` (`ON DELETE SET NULL`), `(recorded_by, company_id) -> company_memberships(user_id, company_id)`
- **Unique:** `(company_id, UPPER(income_number))` active
- **Constraints:** `amount > 0`, `payment_method IN ('cash', 'card', 'bank_transfer', 'check', 'online')`, `status IN ('pending', 'received', 'cancelled')`.

---

### 3.8 Audit Logging

#### 21. `activity_logs`
Immutable audit trail capturing business events, actor identity, `old_values`/`new_values` (`JSONB`), `INET` client IP, and user agent.
- **PK:** `id`
- **FKs:** `company_id -> companies(id)`, `user_id -> users(id)` (`ON DELETE SET NULL`).

---

## 4. Critical Transactional Workflows (Native SQL Patterns)

1. **Create Sale (`POST /api/sales`):**
   - Executed inside `BEGIN ... COMMIT`.
   - Sort requested `product_id`s ascending and execute `SELECT id, stock_quantity, selling_price, status FROM products WHERE id = ANY($1) AND company_id = $2 AND deleted_at IS NULL ORDER BY id FOR UPDATE` (prevents deadlocks and race conditions).
   - Verify active status and `stock_quantity >= requested_quantity`.
   - Insert `sales`, `sale_items`, decrement `products.stock_quantity`, insert `inventory_transactions` (`sale_out`).
   - If initial payment > 0: insert `payments` (`sale_receipt`) and `income` (`Sales Revenue`).
   - Insert `activity_logs`.
2. **Cancel Sale (`PATCH /api/sales/:id/status` -> `'cancelled'`):**
   - Lock `sales` row (`FOR UPDATE`), verify not already cancelled.
   - Lock associated `products`, restore `stock_quantity`, insert `inventory_transactions` (`sale_return`), update `sales.order_status = 'cancelled'`, log activity.
3. **Receive Purchase Order (`PATCH /api/purchases/:id/receive`):**
   - Lock `purchases` row (`FOR UPDATE`), verify status is `'ordered'` or `'partial_received'`.
   - Lock `purchase_items` and `products` in ascending `product_id` order.
   - Update `purchase_items.received_quantity`, increment `products.stock_quantity`, insert `inventory_transactions` (`purchase_in`), set `purchases.purchase_status = 'received'` and `received_at = NOW()`, log activity.
4. **Manual Stock Adjustment (`POST /api/inventory/adjustments`):**
   - Lock target `products` row (`FOR UPDATE`), compute `quantity_after`, reject if `< 0`, update `products.stock_quantity`, insert `inventory_transactions` (`adjustment_in | adjustment_out | damage_out`), log activity.

---

## 5. Multi-Company Authentication, Isolation & RBAC Enforcement

1. **Email-Only Login + Post-Login Company Selection Flow:**
   - **Step 1 (`POST /api/auth/login`):** Authenticates `email` (`LOWER(email)`) + `password` against `users` (`deleted_at IS NULL AND status = 'active'`), then queries active `company_memberships` joined with active `companies` and `roles`.
   - **0 active memberships:** Reject with HTTP `403`.
   - **1 active membership:** Issue a tenant-scoped JWT (`{ sub: userId, companyId, membershipId, roleId, tokenVersion }`) directly.
   - **>1 active memberships:** Return `{ requiresCompanySelection: true, selectionToken, companies: [...] }` using a short-lived pre-auth selection JWT (`scope: 'company_select'`).
   - **Step 2 (`POST /api/auth/select-company` / `POST /api/auth/switch-company`):** Validates the user's active membership for the chosen `company_id` and issues a tenant-scoped JWT bound to that single company context.
2. **Application-Layer Scoping:** Every tenant API request carries `req.user.companyId` from the verified JWT + live DB check (`users.token_version`, `users.status`, and `company_memberships.status = 'active'`). Every SQL query filters by `WHERE company_id = $1 AND deleted_at IS NULL`.
3. **Database-Layer Foreign Key Guards:** Mandatory child-to-parent FKs use composite `(parent_id, company_id) REFERENCES parent(id, company_id)` and `(actor_id, company_id) REFERENCES company_memberships(user_id, company_id)`, making cross-tenant references impossible even under application bugs.
4. **RBAC Resolution:** Middleware loads active role permissions for `(user_id, company_id)` via:
   ```sql
   SELECT p.code
   FROM company_memberships cm
   JOIN users u ON u.id = cm.user_id
   JOIN companies c ON c.id = cm.company_id
   JOIN roles r ON r.id = cm.role_id AND r.company_id = cm.company_id
   JOIN role_permissions rp ON rp.role_id = r.id
   JOIN permissions p ON p.id = rp.permission_id
   WHERE cm.user_id = $1
     AND cm.company_id = $2
     AND cm.status = 'active'
     AND u.deleted_at IS NULL AND u.status = 'active'
     AND c.deleted_at IS NULL AND c.is_active = TRUE;
   ```

---

## 6. Indexing Strategy

| Index Category | Purpose | Representative Indexes |
|---|---|---|
| **Partial Unique Indexes** | Enforce case-insensitive uniqueness only across active (`deleted_at IS NULL`) rows per company | `uq_companies_slug_active`, `uq_users_email_active`, `uq_products_company_sku_active`, `uq_sales_company_invoice_active`, `uq_purchases_company_po_active` |
| **Tenant + Date Descending** | Fast paginated lists, recent dashboard feeds, and date-range reports | `idx_sales_company_sale_date`, `idx_purchases_company_order_date`, `idx_inv_txn_company_created`, `idx_expenses_company_date`, `idx_income_company_date`, `idx_activity_logs_company_created` |
| **Low-Stock Partial Index** | Instant dashboard & alert queries without full table scans | `idx_products_low_stock` (`WHERE deleted_at IS NULL AND status = 'active' AND stock_quantity <= min_stock_level`) |
| **Foreign Key & Filter Indexes** | Fast joins for detail pages, category filters, and customer/supplier ledgers | `idx_products_company_category`, `idx_sale_items_sale_id`, `idx_purchase_items_purchase_id`, `idx_sales_company_customer`, `idx_purchases_company_supplier`, `idx_employees_company_department` |
| **Partial Token/XOR Indexes** | Fast password-reset lookups and sparse FK filtering without indexing NULLs | `idx_users_reset_token_hash`, `idx_payments_sale_id`, `idx_payments_purchase_id` |
