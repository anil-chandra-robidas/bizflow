-- ============================================================================
-- BizFlow Enterprise ERP — PostgreSQL Database Schema (Phase 3 Design)
-- ============================================================================
-- Engine:       PostgreSQL 14+ (Native SQL only — NO ORM)
-- Architecture: Multi-company isolated, 3NF normalized, ACID-compliant
-- Tables:       21 core tables (20 PRD tables + company_memberships)
-- Note:         Do NOT execute until schema design is reviewed and approved.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Shared Trigger Function: Automatically maintain updated_at timestamps
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 1. MULTI-COMPANY TENANCY & RBAC MODULE
-- ============================================================================

-- 1.1 companies — Tenant root storing organization profile & ERP settings
CREATE TABLE companies (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name                    VARCHAR(200) NOT NULL,
    slug                    VARCHAR(120) NOT NULL,
    legal_name              VARCHAR(200),
    tax_id                  VARCHAR(100),
    email                   VARCHAR(255),
    phone                   VARCHAR(50),
    address                 TEXT,
    logo_url                TEXT,
    currency_code           CHAR(3) NOT NULL DEFAULT 'USD',
    default_tax_rate        NUMERIC(5, 2) NOT NULL DEFAULT 0.00
                                CHECK (default_tax_rate >= 0 AND default_tax_rate <= 100),
    timezone                VARCHAR(100) NOT NULL DEFAULT 'UTC',
    fiscal_year_start_month SMALLINT NOT NULL DEFAULT 1
                                CHECK (fiscal_year_start_month BETWEEN 1 AND 12),
    subscription_plan       VARCHAR(50) NOT NULL DEFAULT 'enterprise'
                                CHECK (subscription_plan IN ('starter', 'growth', 'enterprise')),
    subscription_status     VARCHAR(30) NOT NULL DEFAULT 'active'
                                CHECK (subscription_status IN ('trial', 'active', 'past_due', 'cancelled')),
    notification_preferences JSONB NOT NULL DEFAULT '{"lowStockAlerts": true, "orderUpdates": true, "paymentReceipts": true}'::jsonb,
    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at              TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_companies_slug_active
    ON companies (LOWER(slug))
    WHERE deleted_at IS NULL;

CREATE TRIGGER trg_companies_updated_at
    BEFORE UPDATE ON companies
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 1.2 roles — Company-scoped RBAC roles (Super Admin, Admin, Manager, Staff, custom)
CREATE TABLE roles (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id  BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    name        VARCHAR(100) NOT NULL,
    slug        VARCHAR(100) NOT NULL,
    description TEXT,
    is_system   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_roles_id_company UNIQUE (id, company_id),
    CONSTRAINT uq_roles_company_slug UNIQUE (company_id, slug),
    CONSTRAINT uq_roles_company_name UNIQUE (company_id, name)
);

CREATE INDEX idx_roles_company_id ON roles (company_id);

CREATE TRIGGER trg_roles_updated_at
    BEFORE UPDATE ON roles
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 1.3 permissions — System-wide granular permission catalog (module:action)
CREATE TABLE permissions (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        VARCHAR(100) NOT NULL UNIQUE,
    module      VARCHAR(60) NOT NULL,
    action      VARCHAR(40) NOT NULL,
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_permissions_module_action UNIQUE (module, action)
);

CREATE INDEX idx_permissions_module ON permissions (module);

-- 1.4 role_permissions — Many-to-many mapping between roles and permissions
CREATE TABLE role_permissions (
    role_id       BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id BIGINT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role_id, permission_id)
);

CREATE INDEX idx_role_permissions_permission_id ON role_permissions (permission_id);

-- 1.5 users — Global user identity and authentication credentials
CREATE TABLE users (
    id                     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name              VARCHAR(150) NOT NULL,
    email                  VARCHAR(255) NOT NULL,
    password_hash          VARCHAR(255) NOT NULL,
    phone                  VARCHAR(50),
    avatar_url             TEXT,
    status                 VARCHAR(30) NOT NULL DEFAULT 'active'
                               CHECK (status IN ('active', 'suspended')),
    two_factor_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
    token_version          INTEGER NOT NULL DEFAULT 1 CHECK (token_version >= 1),
    reset_token_hash       VARCHAR(255),
    reset_token_expires_at TIMESTAMPTZ,
    last_login_at          TIMESTAMPTZ,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at             TIMESTAMPTZ
);

-- Email is globally unique for active users to support email+password login without a tenant selector
CREATE UNIQUE INDEX uq_users_email_active
    ON users (LOWER(email))
    WHERE deleted_at IS NULL;

CREATE INDEX idx_users_status ON users (status) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_reset_token_hash ON users (reset_token_hash) WHERE reset_token_hash IS NOT NULL;

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 1.6 company_memberships — Many-to-many user-to-company memberships with company-scoped role
CREATE TABLE company_memberships (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    role_id    BIGINT NOT NULL,
    status     VARCHAR(30) NOT NULL DEFAULT 'active'
                   CHECK (status IN ('invited', 'active', 'suspended')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_company_memberships_user_company UNIQUE (user_id, company_id),
    CONSTRAINT fk_company_memberships_role_company
        FOREIGN KEY (role_id, company_id) REFERENCES roles(id, company_id) ON DELETE RESTRICT
);

CREATE INDEX idx_company_memberships_user_status ON company_memberships (user_id, status);
CREATE INDEX idx_company_memberships_company_status ON company_memberships (company_id, status);
CREATE INDEX idx_company_memberships_role_id ON company_memberships (role_id);

CREATE TRIGGER trg_company_memberships_updated_at
    BEFORE UPDATE ON company_memberships
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 2. CATALOG & INVENTORY MODULE
-- ============================================================================

-- 2.1 categories — Product classification per company
CREATE TABLE categories (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id  BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    name        VARCHAR(120) NOT NULL,
    code        VARCHAR(50) NOT NULL,
    description TEXT,
    status      VARCHAR(20) NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'inactive')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at  TIMESTAMPTZ,
    CONSTRAINT uq_categories_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX uq_categories_company_name_active
    ON categories (company_id, LOWER(name))
    WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_categories_company_code_active
    ON categories (company_id, UPPER(code))
    WHERE deleted_at IS NULL;

CREATE INDEX idx_categories_company_status ON categories (company_id, status) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_categories_updated_at
    BEFORE UPDATE ON categories
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2.2 products — Master product catalog & authoritative current stock balance
CREATE TABLE products (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id      BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    category_id     BIGINT REFERENCES categories(id) ON DELETE RESTRICT,
    sku             VARCHAR(80) NOT NULL,
    name            VARCHAR(200) NOT NULL,
    description     TEXT,
    unit            VARCHAR(30) NOT NULL DEFAULT 'pcs',
    purchase_price  NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (purchase_price >= 0),
    selling_price   NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (selling_price >= 0),
    stock_quantity  INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    min_stock_level INTEGER NOT NULL DEFAULT 0 CHECK (min_stock_level >= 0),
    image_url       TEXT,
    status          VARCHAR(20) NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'inactive', 'discontinued')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ,
    CONSTRAINT uq_products_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX uq_products_company_sku_active
    ON products (company_id, UPPER(sku))
    WHERE deleted_at IS NULL;

CREATE INDEX idx_products_company_category ON products (company_id, category_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_products_company_status ON products (company_id, status) WHERE deleted_at IS NULL;
CREATE INDEX idx_products_company_name ON products (company_id, LOWER(name)) WHERE deleted_at IS NULL;
-- Partial index targeting low-stock & out-of-stock alert queries
CREATE INDEX idx_products_low_stock
    ON products (company_id, stock_quantity, min_stock_level)
    WHERE deleted_at IS NULL AND status = 'active' AND stock_quantity <= min_stock_level;

CREATE TRIGGER trg_products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 3. CRM & SRM MODULE (CUSTOMERS & SUPPLIERS)
-- ============================================================================

-- 3.1 customers — B2B/B2C customer accounts
CREATE TABLE customers (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id       BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    name             VARCHAR(200) NOT NULL,
    contact_person   VARCHAR(150),
    email            VARCHAR(255),
    phone            VARCHAR(50),
    billing_address  TEXT,
    shipping_address TEXT,
    tax_number       VARCHAR(100),
    payment_terms    VARCHAR(50) NOT NULL DEFAULT 'net_30',
    credit_limit     NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (credit_limit >= 0),
    status           VARCHAR(20) NOT NULL DEFAULT 'active'
                         CHECK (status IN ('active', 'inactive')),
    notes            TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at       TIMESTAMPTZ,
    CONSTRAINT uq_customers_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX uq_customers_company_email_active
    ON customers (company_id, LOWER(email))
    WHERE deleted_at IS NULL AND email IS NOT NULL;

CREATE INDEX idx_customers_company_name ON customers (company_id, LOWER(name)) WHERE deleted_at IS NULL;
CREATE INDEX idx_customers_company_status ON customers (company_id, status) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_customers_updated_at
    BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.2 suppliers — Vendor & procurement partner directory
CREATE TABLE suppliers (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id     BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    company_name   VARCHAR(200) NOT NULL,
    contact_person VARCHAR(150),
    email          VARCHAR(255),
    phone          VARCHAR(50),
    address        TEXT,
    tax_number     VARCHAR(100),
    payment_terms  VARCHAR(50) NOT NULL DEFAULT 'net_30',
    status         VARCHAR(20) NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active', 'inactive')),
    notes          TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at     TIMESTAMPTZ,
    CONSTRAINT uq_suppliers_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX uq_suppliers_company_email_active
    ON suppliers (company_id, LOWER(email))
    WHERE deleted_at IS NULL AND email IS NOT NULL;

CREATE INDEX idx_suppliers_company_name ON suppliers (company_id, LOWER(company_name)) WHERE deleted_at IS NULL;
CREATE INDEX idx_suppliers_company_status ON suppliers (company_id, status) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_suppliers_updated_at
    BEFORE UPDATE ON suppliers
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 4. HUMAN RESOURCES MODULE (DEPARTMENTS & EMPLOYEES)
-- ============================================================================

-- 4.1 departments — Organizational units (manager FK added after employees table)
CREATE TABLE departments (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id          BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    name                VARCHAR(120) NOT NULL,
    code                VARCHAR(50),
    description         TEXT,
    location            VARCHAR(150),
    manager_employee_id BIGINT,
    status              VARCHAR(20) NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active', 'inactive')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ,
    CONSTRAINT uq_departments_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX uq_departments_company_name_active
    ON departments (company_id, LOWER(name))
    WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_departments_company_code_active
    ON departments (company_id, UPPER(code))
    WHERE deleted_at IS NULL AND code IS NOT NULL;

CREATE INDEX idx_departments_company_status ON departments (company_id, status) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_departments_updated_at
    BEFORE UPDATE ON departments
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4.2 employees — Staff directory with optional link to user login account
CREATE TABLE employees (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id      BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    department_id   BIGINT REFERENCES departments(id) ON DELETE SET NULL,
    user_id         BIGINT REFERENCES users(id) ON DELETE SET NULL,
    employee_code   VARCHAR(50) NOT NULL,
    full_name       VARCHAR(150) NOT NULL,
    email           VARCHAR(255) NOT NULL,
    phone           VARCHAR(50),
    designation     VARCHAR(120) NOT NULL,
    employment_type VARCHAR(30) NOT NULL DEFAULT 'full_time'
                        CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'intern')),
    salary          NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (salary >= 0),
    hire_date       DATE NOT NULL,
    location        VARCHAR(150),
    status          VARCHAR(30) NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'on_leave', 'inactive', 'terminated')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ,
    CONSTRAINT uq_employees_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX uq_employees_company_code_active
    ON employees (company_id, UPPER(employee_code))
    WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_employees_company_email_active
    ON employees (company_id, LOWER(email))
    WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_employees_company_user_active
    ON employees (company_id, user_id)
    WHERE deleted_at IS NULL AND user_id IS NOT NULL;

CREATE INDEX idx_employees_company_department ON employees (company_id, department_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_employees_company_status ON employees (company_id, status) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_employees_updated_at
    BEFORE UPDATE ON employees
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Deferred FK resolving circular dependency between departments and employees
ALTER TABLE departments
    ADD CONSTRAINT fk_departments_manager_employee
    FOREIGN KEY (manager_employee_id) REFERENCES employees(id) ON DELETE SET NULL;

-- ============================================================================
-- 5. SALES & PURCHASE WORKFLOWS
-- ============================================================================

-- 5.1 sales — Customer sales orders / invoices
CREATE TABLE sales (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id      BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    customer_id     BIGINT NOT NULL,
    created_by      BIGINT NOT NULL,
    invoice_number  VARCHAR(60) NOT NULL,
    sale_date       DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date        DATE,
    payment_terms   VARCHAR(50) NOT NULL DEFAULT 'due_on_receipt',
    subtotal        NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (subtotal >= 0),
    discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
    tax_rate        NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (tax_rate >= 0 AND tax_rate <= 100),
    tax_amount      NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
    grand_total     NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (grand_total >= 0),
    paid_amount     NUMERIC(14, 2) NOT NULL DEFAULT 0.00
                        CHECK (paid_amount >= 0 AND paid_amount <= grand_total),
    payment_status  VARCHAR(20) NOT NULL DEFAULT 'pending'
                        CHECK (payment_status IN ('pending', 'partial', 'paid', 'overdue', 'refunded')),
    order_status    VARCHAR(20) NOT NULL DEFAULT 'completed'
                        CHECK (order_status IN ('draft', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled')),
    notes           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ,
    CONSTRAINT uq_sales_id_company UNIQUE (id, company_id),
    CONSTRAINT chk_sales_due_date CHECK (due_date IS NULL OR due_date >= sale_date),
    CONSTRAINT fk_sales_customer_company
        FOREIGN KEY (customer_id, company_id) REFERENCES customers(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_sales_created_by_membership
        FOREIGN KEY (created_by, company_id) REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX uq_sales_company_invoice_active
    ON sales (company_id, UPPER(invoice_number))
    WHERE deleted_at IS NULL;

CREATE INDEX idx_sales_company_sale_date ON sales (company_id, sale_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_sales_company_customer ON sales (company_id, customer_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_sales_company_statuses ON sales (company_id, payment_status, order_status) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_sales_updated_at
    BEFORE UPDATE ON sales
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5.2 sale_items — Line items per sales invoice (with historical product snapshots)
CREATE TABLE sale_items (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id      BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    sale_id         BIGINT NOT NULL,
    product_id      BIGINT NOT NULL,
    product_name    VARCHAR(200) NOT NULL,
    sku             VARCHAR(80) NOT NULL,
    quantity        INTEGER NOT NULL CHECK (quantity > 0),
    unit_price      NUMERIC(14, 2) NOT NULL CHECK (unit_price >= 0),
    discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
    line_total      NUMERIC(14, 2) NOT NULL CHECK (line_total >= 0),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_sale_items_sale_company
        FOREIGN KEY (sale_id, company_id) REFERENCES sales(id, company_id) ON DELETE CASCADE,
    CONSTRAINT fk_sale_items_product_company
        FOREIGN KEY (product_id, company_id) REFERENCES products(id, company_id) ON DELETE RESTRICT
);

CREATE INDEX idx_sale_items_sale_id ON sale_items (sale_id);
CREATE INDEX idx_sale_items_company_product ON sale_items (company_id, product_id);

-- 5.3 purchases — Supplier purchase orders
CREATE TABLE purchases (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id         BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    supplier_id        BIGINT NOT NULL,
    created_by         BIGINT NOT NULL,
    po_number          VARCHAR(60) NOT NULL,
    order_date         DATE NOT NULL DEFAULT CURRENT_DATE,
    expected_date      DATE,
    received_at        TIMESTAMPTZ,
    warehouse_location VARCHAR(150) NOT NULL DEFAULT 'Main Warehouse',
    subtotal           NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (subtotal >= 0),
    discount_amount    NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
    tax_amount         NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
    grand_total        NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (grand_total >= 0),
    paid_amount        NUMERIC(14, 2) NOT NULL DEFAULT 0.00
                           CHECK (paid_amount >= 0 AND paid_amount <= grand_total),
    payment_status     VARCHAR(20) NOT NULL DEFAULT 'pending'
                           CHECK (payment_status IN ('pending', 'partial', 'paid', 'overdue')),
    purchase_status    VARCHAR(20) NOT NULL DEFAULT 'ordered'
                           CHECK (purchase_status IN ('draft', 'ordered', 'partial_received', 'received', 'cancelled')),
    notes              TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at         TIMESTAMPTZ,
    CONSTRAINT uq_purchases_id_company UNIQUE (id, company_id),
    CONSTRAINT chk_purchases_expected_date CHECK (expected_date IS NULL OR expected_date >= order_date),
    CONSTRAINT fk_purchases_supplier_company
        FOREIGN KEY (supplier_id, company_id) REFERENCES suppliers(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_purchases_created_by_membership
        FOREIGN KEY (created_by, company_id) REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX uq_purchases_company_po_active
    ON purchases (company_id, UPPER(po_number))
    WHERE deleted_at IS NULL;

CREATE INDEX idx_purchases_company_order_date ON purchases (company_id, order_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_purchases_company_supplier ON purchases (company_id, supplier_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_purchases_company_statuses ON purchases (company_id, purchase_status, payment_status) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_purchases_updated_at
    BEFORE UPDATE ON purchases
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5.4 purchase_items — Line items per purchase order
CREATE TABLE purchase_items (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id        BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    purchase_id       BIGINT NOT NULL,
    product_id        BIGINT NOT NULL,
    product_name      VARCHAR(200) NOT NULL,
    sku               VARCHAR(80) NOT NULL,
    quantity          INTEGER NOT NULL CHECK (quantity > 0),
    received_quantity INTEGER NOT NULL DEFAULT 0
                          CHECK (received_quantity >= 0 AND received_quantity <= quantity),
    unit_cost         NUMERIC(14, 2) NOT NULL CHECK (unit_cost >= 0),
    line_total        NUMERIC(14, 2) NOT NULL CHECK (line_total >= 0),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_purchase_items_purchase_company
        FOREIGN KEY (purchase_id, company_id) REFERENCES purchases(id, company_id) ON DELETE CASCADE,
    CONSTRAINT fk_purchase_items_product_company
        FOREIGN KEY (product_id, company_id) REFERENCES products(id, company_id) ON DELETE RESTRICT
);

CREATE INDEX idx_purchase_items_purchase_id ON purchase_items (purchase_id);
CREATE INDEX idx_purchase_items_company_product ON purchase_items (company_id, product_id);

-- 5.5 purchase_receipt_events — Durable goods-receipt replay protection
CREATE TABLE purchase_receipt_events (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id      BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    purchase_id     BIGINT NOT NULL,
    created_by      BIGINT NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    request_hash    CHAR(64) NOT NULL,
    response_status SMALLINT NOT NULL CHECK (response_status BETWEEN 200 AND 299),
    response_body   JSONB NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_purchase_receipt_events_id_company UNIQUE (id, company_id),
    CONSTRAINT chk_purchase_receipt_events_key
        CHECK (idempotency_key <> '' AND LENGTH(idempotency_key) <= 128
               AND idempotency_key ~ '^[A-Za-z0-9._~-]+$'),
    CONSTRAINT chk_purchase_receipt_events_request_hash
        CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT fk_purchase_receipt_events_purchase_company
        FOREIGN KEY (purchase_id, company_id)
        REFERENCES purchases(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_purchase_receipt_events_created_by_membership
        FOREIGN KEY (created_by, company_id)
        REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT,
    CONSTRAINT uq_purchase_receipt_events_company_key UNIQUE (company_id, idempotency_key)
);

CREATE INDEX idx_purchase_receipt_events_company_purchase
    ON purchase_receipt_events (company_id, purchase_id, created_at DESC);

-- ============================================================================
-- 6. INVENTORY STOCK MOVEMENT LEDGER
-- ============================================================================

-- 6.1 inventory_transactions — Append-only stock movement audit trail
CREATE TABLE inventory_transactions (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id         BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    product_id         BIGINT NOT NULL,
    created_by         BIGINT NOT NULL,
    transaction_type   VARCHAR(30) NOT NULL
                           CHECK (transaction_type IN (
                               'opening_stock',
                               'purchase_in',
                               'sale_out',
                               'sale_return',
                               'adjustment_in',
                               'adjustment_out',
                               'damage_out'
                           )),
    quantity_change    INTEGER NOT NULL CHECK (quantity_change <> 0),
    quantity_before    INTEGER NOT NULL CHECK (quantity_before >= 0),
    quantity_after     INTEGER NOT NULL CHECK (quantity_after >= 0),
    reference_type     VARCHAR(30) NOT NULL
                           CHECK (reference_type IN ('sale', 'purchase', 'manual_adjustment', 'opening_balance')),
    reference_id       BIGINT,
    reference_code     VARCHAR(80),
    warehouse_location VARCHAR(150) NOT NULL DEFAULT 'Main Warehouse',
    notes              TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_inv_txn_sign CHECK (
        (transaction_type IN ('opening_stock', 'purchase_in', 'sale_return', 'adjustment_in') AND quantity_change > 0)
        OR
        (transaction_type IN ('sale_out', 'adjustment_out', 'damage_out') AND quantity_change < 0)
    ),
    CONSTRAINT chk_inv_txn_math CHECK (quantity_after = quantity_before + quantity_change),
    CONSTRAINT fk_inv_txn_product_company
        FOREIGN KEY (product_id, company_id) REFERENCES products(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_inv_txn_created_by_membership
        FOREIGN KEY (created_by, company_id) REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT
);

CREATE INDEX idx_inv_txn_company_created ON inventory_transactions (company_id, created_at DESC);
CREATE INDEX idx_inv_txn_company_product ON inventory_transactions (company_id, product_id, created_at DESC);
CREATE INDEX idx_inv_txn_reference ON inventory_transactions (company_id, reference_type, reference_id);

-- ============================================================================
-- 7. FINANCE & PAYMENTS MODULE
-- ============================================================================

-- 7.1 payments — Customer receipts & supplier payouts (XOR linked to sale or purchase)
CREATE TABLE payments (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id       BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    payment_number   VARCHAR(60) NOT NULL,
    payment_type     VARCHAR(30) NOT NULL
                         CHECK (payment_type IN ('sale_receipt', 'purchase_payout', 'sale_refund')),
    sale_id          BIGINT REFERENCES sales(id) ON DELETE RESTRICT,
    purchase_id      BIGINT REFERENCES purchases(id) ON DELETE RESTRICT,
    amount           NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    payment_method   VARCHAR(40) NOT NULL
                         CHECK (payment_method IN ('cash', 'card', 'bank_transfer', 'check', 'online')),
    payment_date     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reference_number VARCHAR(120),
    status           VARCHAR(20) NOT NULL DEFAULT 'completed'
                         CHECK (status IN ('pending', 'completed', 'failed', 'voided')),
    notes            TEXT,
    recorded_by      BIGINT NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_payments_id_company UNIQUE (id, company_id),
    CONSTRAINT uq_payments_company_number UNIQUE (company_id, payment_number),
    CONSTRAINT chk_payments_target_xor CHECK (
        (payment_type IN ('sale_receipt', 'sale_refund') AND sale_id IS NOT NULL AND purchase_id IS NULL)
        OR
        (payment_type = 'purchase_payout' AND purchase_id IS NOT NULL AND sale_id IS NULL)
    ),
    CONSTRAINT fk_payments_recorded_by_membership
        FOREIGN KEY (recorded_by, company_id) REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT
);

CREATE INDEX idx_payments_company_date ON payments (company_id, payment_date DESC);
CREATE INDEX idx_payments_sale_id ON payments (sale_id) WHERE sale_id IS NOT NULL;
CREATE INDEX idx_payments_purchase_id ON payments (purchase_id) WHERE purchase_id IS NOT NULL;
CREATE INDEX idx_payments_company_type_status ON payments (company_id, payment_type, status);

-- 7.2 expenses — Operating expenses and supplier payment outflows
CREATE TABLE expenses (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id       BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    expense_number   VARCHAR(60) NOT NULL,
    category         VARCHAR(80) NOT NULL,
    title            VARCHAR(200) NOT NULL,
    vendor_name      VARCHAR(200),
    supplier_id      BIGINT REFERENCES suppliers(id) ON DELETE SET NULL,
    payment_id       BIGINT REFERENCES payments(id) ON DELETE SET NULL,
    amount           NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    expense_date     DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_method   VARCHAR(40) NOT NULL DEFAULT 'bank_transfer'
                         CHECK (payment_method IN ('cash', 'card', 'bank_transfer', 'check', 'online')),
    reference_number VARCHAR(120),
    status           VARCHAR(20) NOT NULL DEFAULT 'paid'
                         CHECK (status IN ('pending', 'paid', 'cancelled')),
    notes            TEXT,
    recorded_by      BIGINT NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at       TIMESTAMPTZ,
    CONSTRAINT uq_expenses_id_company UNIQUE (id, company_id),
    CONSTRAINT fk_expenses_recorded_by_membership
        FOREIGN KEY (recorded_by, company_id) REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX uq_expenses_company_number_active
    ON expenses (company_id, UPPER(expense_number))
    WHERE deleted_at IS NULL;

CREATE INDEX idx_expenses_company_date ON expenses (company_id, expense_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_expenses_company_category ON expenses (company_id, category) WHERE deleted_at IS NULL;
CREATE INDEX idx_expenses_company_status ON expenses (company_id, status) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_expenses_updated_at
    BEFORE UPDATE ON expenses
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 7.3 purchase_payment_events — Durable supplier-payment replay protection
CREATE TABLE purchase_payment_events (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id      BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    purchase_id     BIGINT NOT NULL,
    payment_id      BIGINT,
    expense_id      BIGINT,
    created_by      BIGINT NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    request_hash    CHAR(64) NOT NULL,
    response_status SMALLINT NOT NULL CHECK (response_status BETWEEN 200 AND 299),
    response_body   JSONB NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_purchase_payment_events_id_company UNIQUE (id, company_id),
    CONSTRAINT chk_purchase_payment_events_key
        CHECK (idempotency_key <> '' AND LENGTH(idempotency_key) <= 128
               AND idempotency_key ~ '^[A-Za-z0-9._~-]+$'),
    CONSTRAINT chk_purchase_payment_events_request_hash
        CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT fk_purchase_payment_events_purchase_company
        FOREIGN KEY (purchase_id, company_id)
        REFERENCES purchases(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_purchase_payment_events_payment_company
        FOREIGN KEY (payment_id, company_id)
        REFERENCES payments(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_purchase_payment_events_expense_company
        FOREIGN KEY (expense_id, company_id)
        REFERENCES expenses(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_purchase_payment_events_created_by_membership
        FOREIGN KEY (created_by, company_id)
        REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT,
    CONSTRAINT uq_purchase_payment_events_company_key UNIQUE (company_id, idempotency_key)
);

CREATE INDEX idx_purchase_payment_events_company_purchase
    ON purchase_payment_events (company_id, purchase_id, created_at DESC);

-- 7.4 income — Operating revenue and sales receipts
CREATE TABLE income (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id       BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    income_number    VARCHAR(60) NOT NULL,
    category         VARCHAR(80) NOT NULL,
    title            VARCHAR(200) NOT NULL,
    source_name      VARCHAR(200),
    sale_id          BIGINT REFERENCES sales(id) ON DELETE SET NULL,
    payment_id       BIGINT REFERENCES payments(id) ON DELETE SET NULL,
    amount           NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    income_date      DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_method   VARCHAR(40) NOT NULL DEFAULT 'bank_transfer'
                         CHECK (payment_method IN ('cash', 'card', 'bank_transfer', 'check', 'online')),
    reference_number VARCHAR(120),
    status           VARCHAR(20) NOT NULL DEFAULT 'received'
                         CHECK (status IN ('pending', 'received', 'cancelled')),
    notes            TEXT,
    recorded_by      BIGINT NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at       TIMESTAMPTZ,
    CONSTRAINT fk_income_recorded_by_membership
        FOREIGN KEY (recorded_by, company_id) REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX uq_income_company_number_active
    ON income (company_id, UPPER(income_number))
    WHERE deleted_at IS NULL;

CREATE INDEX idx_income_company_date ON income (company_id, income_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_income_company_category ON income (company_id, category) WHERE deleted_at IS NULL;
CREATE INDEX idx_income_company_status ON income (company_id, status) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_income_updated_at
    BEFORE UPDATE ON income
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 8. AUDIT & ACTIVITY LOGGING MODULE
-- ============================================================================

-- 8.1 activity_logs — Immutable system audit trail & recent dashboard feed
CREATE TABLE activity_logs (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id  BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
    action      VARCHAR(80) NOT NULL,
    entity_type VARCHAR(60) NOT NULL,
    entity_id   BIGINT,
    description TEXT NOT NULL,
    old_values  JSONB,
    new_values  JSONB,
    ip_address  INET,
    user_agent  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_activity_logs_company_created ON activity_logs (company_id, created_at DESC);
CREATE INDEX idx_activity_logs_company_entity ON activity_logs (company_id, entity_type, entity_id);
CREATE INDEX idx_activity_logs_company_user ON activity_logs (company_id, user_id, created_at DESC);
