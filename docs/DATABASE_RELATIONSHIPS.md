# BizFlow ERP — Database Relationships & ER Specification

**Schema Source:** [schema.sql](file:///D:/BizFlow/database/schema.sql)  
**Design Doc:** [DATABASE_DESIGN.md](file:///D:/BizFlow/docs/DATABASE_DESIGN.md)

---

## 1. Entity-Relationship Overview (Mermaid)

### 1.1 Tenancy, Multi-Company Membership, RBAC & HR Relationships

```mermaid
erDiagram
    companies ||--o{ roles : "owns"
    companies ||--o{ company_memberships : "has_members"
    users ||--o{ company_memberships : "belongs_to"
    roles ||--o{ company_memberships : "assigned_in"
    roles ||--o{ role_permissions : "grants"
    permissions ||--o{ role_permissions : "mapped_in"

    companies ||--o{ departments : "organizes"
    companies ||--o{ employees : "employs"
    departments ||--o{ employees : "contains"
    employees o|--|| departments : "manages (optional)"
    users o|--o{ employees : "linked_profile (per company)"

    companies {
        bigint id PK
        varchar slug UK
        varchar name
        char currency_code
    }
    roles {
        bigint id PK
        bigint company_id FK
        varchar slug
    }
    permissions {
        bigint id PK
        varchar code UK
        varchar module
        varchar action
    }
    role_permissions {
        bigint role_id PK,FK
        bigint permission_id PK,FK
    }
    users {
        bigint id PK
        varchar email UK
        varchar full_name
        int token_version
    }
    company_memberships {
        bigint id PK
        bigint user_id FK
        bigint company_id FK
        bigint role_id FK
        varchar status
    }
    departments {
        bigint id PK
        bigint company_id FK
        bigint manager_employee_id FK
        varchar name
    }
    employees {
        bigint id PK
        bigint company_id FK
        bigint department_id FK
        bigint user_id FK
        varchar employee_code
    }
```

### 1.2 Catalog, Inventory, Orders, Finance & Audit Relationships

```mermaid
erDiagram
    companies ||--o{ categories : "owns"
    companies ||--o{ products : "owns"
    companies ||--o{ customers : "serves"
    companies ||--o{ suppliers : "sources_from"
    companies ||--o{ sales : "records"
    companies ||--o{ purchases : "issues"
    companies ||--o{ payments : "settles"
    companies ||--o{ expenses : "tracks"
    companies ||--o{ income : "tracks"
    companies ||--o{ activity_logs : "audits"

    categories ||--o{ products : "classifies"
    customers ||--o{ sales : "places"
    suppliers ||--o{ purchases : "fulfills"
    company_memberships ||--o{ sales : "created_by"
    company_memberships ||--o{ purchases : "created_by"

    sales ||--|{ sale_items : "contains"
    products ||--o{ sale_items : "sold_in"
    purchases ||--|{ purchase_items : "contains"
    products ||--o{ purchase_items : "ordered_in"

    products ||--o{ inventory_transactions : "tracks_stock"
    company_memberships ||--o{ inventory_transactions : "performed_by"

    sales o|--o{ payments : "receives (XOR)"
    purchases o|--o{ payments : "pays (XOR)"
    payments o|--o{ expenses : "linked_outflow"
    payments o|--o{ income : "linked_inflow"
    suppliers o|--o{ expenses : "paid_vendor"
    sales o|--o{ income : "revenue_source"
    users o|--o{ activity_logs : "actor"
```

---

## 2. Complete Foreign Key & Cardinality Matrix

| # | Child Table | FK Column(s) | Parent Table | Referenced Column(s) | Cardinality | On Delete | Tenant Guard |
|---|---|---|---|---|---|---|---|
| 1 | `roles` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 2 | `role_permissions` | `role_id` | `roles` | `id` | `N : 1` | `CASCADE` | Inherited via `roles` |
| 3 | `role_permissions` | `permission_id` | `permissions` | `id` | `N : 1` | `CASCADE` | Global permission catalog |
| 4 | `company_memberships` | `user_id` | `users` | `id` | `N : 1` | `RESTRICT` | Global user identity |
| 5 | `company_memberships` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 6 | `company_memberships` | `(role_id, company_id)` | `roles` | `(id, company_id)` | `N : 1` | `RESTRICT` | Composite tenant FK |
| 7 | `categories` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 8 | `products` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 9 | `products` | `category_id` | `categories` | `id` | `N : 1` (nullable) | `RESTRICT` | App + `company_id` |
| 10 | `customers` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 11 | `suppliers` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 12 | `departments` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 13 | `departments` | `manager_employee_id` | `employees` | `id` | `N : 1` (nullable) | `SET NULL` | Deferred FK; same company |
| 14 | `employees` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 15 | `employees` | `department_id` | `departments` | `id` | `N : 1` (nullable) | `SET NULL` | Same company |
| 16 | `employees` | `user_id` | `users` | `id` | `N : 1` (optional; `1:1` per company) | `SET NULL` | Unique `(company_id, user_id)` |
| 17 | `sales` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 18 | `sales` | `(customer_id, company_id)` | `customers` | `(id, company_id)` | `N : 1` | `RESTRICT` | Composite tenant FK |
| 19 | `sales` | `(created_by, company_id)` | `company_memberships` | `(user_id, company_id)` | `N : 1` | `RESTRICT` | Composite membership FK |
| 20 | `sale_items` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 21 | `sale_items` | `(sale_id, company_id)` | `sales` | `(id, company_id)` | `N : 1` | `CASCADE` | Composite tenant FK |
| 22 | `sale_items` | `(product_id, company_id)` | `products` | `(id, company_id)` | `N : 1` | `RESTRICT` | Composite tenant FK |
| 23 | `purchases` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 24 | `purchases` | `(supplier_id, company_id)` | `suppliers` | `(id, company_id)` | `N : 1` | `RESTRICT` | Composite tenant FK |
| 25 | `purchases` | `(created_by, company_id)` | `company_memberships` | `(user_id, company_id)` | `N : 1` | `RESTRICT` | Composite membership FK |
| 26 | `purchase_items` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 27 | `purchase_items` | `(purchase_id, company_id)` | `purchases` | `(id, company_id)` | `N : 1` | `CASCADE` | Composite tenant FK |
| 28 | `purchase_items` | `(product_id, company_id)` | `products` | `(id, company_id)` | `N : 1` | `RESTRICT` | Composite tenant FK |
| 29 | `inventory_transactions` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 30 | `inventory_transactions` | `(product_id, company_id)` | `products` | `(id, company_id)` | `N : 1` | `RESTRICT` | Composite tenant FK |
| 31 | `inventory_transactions` | `(created_by, company_id)` | `company_memberships` | `(user_id, company_id)` | `N : 1` | `RESTRICT` | Composite membership FK |
| 32 | `payments` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 33 | `payments` | `sale_id` | `sales` | `id` | `N : 1` (XOR) | `RESTRICT` | Enforced with `chk_payments_target_xor` |
| 34 | `payments` | `purchase_id` | `purchases` | `id` | `N : 1` (XOR) | `RESTRICT` | Enforced with `chk_payments_target_xor` |
| 35 | `payments` | `(recorded_by, company_id)` | `company_memberships` | `(user_id, company_id)` | `N : 1` | `RESTRICT` | Composite membership FK |
| 36 | `expenses` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 37 | `expenses` | `supplier_id` | `suppliers` | `id` | `N : 1` (nullable) | `SET NULL` | Same company |
| 38 | `expenses` | `payment_id` | `payments` | `id` | `N : 1` (nullable) | `SET NULL` | Same company |
| 39 | `expenses` | `(recorded_by, company_id)` | `company_memberships` | `(user_id, company_id)` | `N : 1` | `RESTRICT` | Composite membership FK |
| 40 | `income` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 41 | `income` | `sale_id` | `sales` | `id` | `N : 1` (nullable) | `SET NULL` | Same company |
| 42 | `income` | `payment_id` | `payments` | `id` | `N : 1` (nullable) | `SET NULL` | Same company |
| 43 | `income` | `(recorded_by, company_id)` | `company_memberships` | `(user_id, company_id)` | `N : 1` | `RESTRICT` | Composite membership FK |
| 44 | `activity_logs` | `company_id` | `companies` | `id` | `N : 1` | `RESTRICT` | Root tenant FK |
| 45 | `activity_logs` | `user_id` | `users` | `id` | `N : 1` (nullable) | `SET NULL` | Global actor reference |

---

## 3. Key Relationship Mechanics

### 3.1 Multi-Company User Membership (`users` ↔ `companies` via `company_memberships`)
- `users` stores global authentication identity (`email`, `password_hash`, `token_version`, `reset_token_hash`).
- `company_memberships` bridges `users` (`M`) and `companies` (`N`) with `UNIQUE (user_id, company_id)` and a composite FK `(role_id, company_id) REFERENCES roles(id, company_id)` so a user can hold different company-scoped roles in different companies without cross-tenant role leakage.
- Operational transaction tables (`sales`, `purchases`, `inventory_transactions`, `payments`, `expenses`, `income`) enforce `(actor_id, company_id) REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT`, guaranteeing at the DB layer that every created transaction belongs to a valid member of that company.

### 3.2 Circular Dependency Resolution (`departments` ↔ `employees`)
- A department can designate a manager (`departments.manager_employee_id`), while an employee belongs to a department (`employees.department_id`).
- To avoid DDL ordering failure, `departments` is created first without its manager foreign key, `employees` is created next referencing `departments(id)`, and `fk_departments_manager_employee` is attached afterward via `ALTER TABLE departments ADD CONSTRAINT ...`.
- Both nullable links use `ON DELETE SET NULL` so removing/archiving an employee or department never causes constraint deadlocks.

### 3.3 Polymorphic / XOR Relationships
1. **`payments` (`sale_id` XOR `purchase_id`):**
   - A single `payments` ledger serves both Accounts Receivable (`sale_receipt`, `sale_refund`) and Accounts Payable (`purchase_payout`).
   - `chk_payments_target_xor` enforces mutually exclusive non-null targets at the PostgreSQL level instead of using an unconstrained `(entity_type, entity_id)` pair.
2. **`inventory_transactions` (`reference_type`, `reference_id`, `reference_code`):**
   - Links stock movements back to `sales`, `purchases`, `manual_adjustment`, or `opening_balance`. Because movements may originate without a parent order (opening stock or manual cycle-count adjustment), `reference_id` is nullable while `reference_code` preserves a human-readable reference (`INV-...`, `PO-...`, `ADJ-...`).

### 3.4 Referential Integrity & Delete Rules
- **Master & Financial Records (`RESTRICT` + Soft Delete / Status Suspension):** `companies`, `users`, `company_memberships`, `categories`, `products`, `customers`, `suppliers`, `sales`, `purchases`, `payments`, `inventory_transactions` use `ON DELETE RESTRICT` to prevent accidental hard deletion of historical financial/inventory records.
- **Owned Line Items & Role Junctions (`CASCADE`):** `sale_items`, `purchase_items`, and `role_permissions` cascade automatically if a draft parent row is hard-deleted.
- **Optional Links (`SET NULL`):** `employees.user_id`, `employees.department_id`, `departments.manager_employee_id`, `expenses.payment_id`/`supplier_id`, `income.payment_id`/`sale_id`, and `activity_logs.user_id` preserve parent records even if the optional reference is cleared.
