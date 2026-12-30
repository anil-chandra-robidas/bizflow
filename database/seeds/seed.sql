-- ============================================================================
-- BizFlow Enterprise ERP — Initial Development Seed Data (Phase 3 Design)
-- ============================================================================
-- Engine: PostgreSQL 14+ (Native SQL only — NO ORM)
-- Note:   Idempotent seed script for local/staging setup.
--         Do NOT execute until database/schema.sql has been approved.
-- Sample employee identities are suspended; use the restricted public demo login.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. System-Wide Permissions Catalog
-- ----------------------------------------------------------------------------
INSERT INTO permissions (code, module, action, description) VALUES
    ('dashboard:read',     'dashboard',   'read',   'View executive dashboard KPIs and charts'),
    ('products:read',      'products',    'read',   'View product catalog and details'),
    ('products:create',    'products',    'create', 'Create new products'),
    ('products:update',    'products',    'update', 'Edit existing products'),
    ('products:delete',    'products',    'delete', 'Soft-delete products'),
    ('categories:read',    'categories',  'read',   'View product categories'),
    ('categories:create',  'categories',  'create', 'Create product categories'),
    ('categories:update',  'categories',  'update', 'Edit product categories'),
    ('categories:delete',  'categories',  'delete', 'Soft-delete product categories'),
    ('inventory:read',     'inventory',   'read',   'View stock levels, low-stock alerts, and stock ledger'),
    ('inventory:adjust',   'inventory',   'adjust', 'Create manual stock adjustments'),
    ('customers:read',     'customers',   'read',   'View customer directory and purchase history'),
    ('customers:create',   'customers',   'create', 'Add new customers'),
    ('customers:update',   'customers',   'update', 'Edit customer details'),
    ('customers:delete',   'customers',   'delete', 'Soft-delete customers'),
    ('suppliers:read',     'suppliers',   'read',   'View supplier directory and PO history'),
    ('suppliers:create',   'suppliers',   'create', 'Add new suppliers'),
    ('suppliers:update',   'suppliers',   'update', 'Edit supplier details'),
    ('suppliers:delete',   'suppliers',   'delete', 'Soft-delete suppliers'),
    ('sales:read',         'sales',       'read',   'View sales orders and invoices'),
    ('sales:create',       'sales',       'create', 'Create sales orders and record customer payments'),
    ('sales:update',       'sales',       'update', 'Update sales status and record follow-up payments'),
    ('sales:delete',       'sales',       'delete', 'Cancel or soft-delete sales orders'),
    ('purchases:read',     'purchases',   'read',   'View purchase orders'),
    ('purchases:create',   'purchases',   'create', 'Create purchase orders'),
    ('purchases:update',   'purchases',   'update', 'Receive purchase orders and record supplier payments'),
    ('purchases:delete',   'purchases',   'delete', 'Cancel or soft-delete purchase orders'),
    ('employees:read',     'employees',   'read',   'View employee directory and profiles'),
    ('employees:create',   'employees',   'create', 'Add employees'),
    ('employees:update',   'employees',   'update', 'Edit employee records'),
    ('employees:delete',   'employees',   'delete', 'Soft-delete employee records'),
    ('employees:salary:read', 'employees', 'salary:read', 'View employee salary and compensation'),
    ('departments:read',   'departments', 'read',   'View departments and rosters'),
    ('departments:create', 'departments', 'create', 'Create departments'),
    ('departments:update', 'departments', 'update', 'Edit departments'),
    ('departments:delete', 'departments', 'delete', 'Soft-delete departments'),
    ('finance:read',       'finance',     'read',   'View finance summary, expenses, income, and ledger'),
    ('finance:create',     'finance',     'create', 'Record income and expense entries'),
    ('finance:update',     'finance',     'update', 'Edit income and expense entries'),
    ('finance:delete',     'finance',     'delete', 'Soft-delete income and expense entries'),
    ('reports:read',       'reports',     'read',   'View analytics reports'),
    ('reports:export',     'reports',     'export', 'Export reports to CSV'),
    ('users:manage',       'users',       'manage', 'Invite, edit, suspend, and remove users'),
    ('roles:manage',       'roles',       'manage', 'Manage roles and permission assignments'),
    ('settings:manage',    'settings',    'manage', 'Manage company settings, tax, currency, and billing')
ON CONFLICT (code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Demo Company, Roles, Users, Master Data & Sample Transactions
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_company_id       BIGINT;
    v_company_2_id     BIGINT;
    v_role_super_id    BIGINT;
    v_role_admin_id    BIGINT;
    v_role_manager_id  BIGINT;
    v_role_staff_id    BIGINT;
    v_role2_super_id   BIGINT;
    v_role2_admin_id   BIGINT;
    v_role2_manager_id BIGINT;
    v_role2_staff_id   BIGINT;

    v_user_super_id    BIGINT;
    v_user_admin_id    BIGINT;
    v_user_manager_id  BIGINT;
    v_user_staff_id    BIGINT;

    v_cat_furn_id      BIGINT;
    v_cat_elec_id      BIGINT;
    v_cat_acc_id       BIGINT;
    v_cat_net_id       BIGINT;

    v_prod_chair_id    BIGINT;
    v_prod_desk_id     BIGINT;
    v_prod_monitor_id  BIGINT;
    v_prod_kbd_id      BIGINT;
    v_prod_router_id   BIGINT;
    v_prod_hub_id      BIGINT;

    v_cust_summit_id   BIGINT;
    v_cust_apex_id     BIGINT;
    v_cust_horizon_id  BIGINT;

    v_sup_global_id    BIGINT;
    v_sup_pacific_id   BIGINT;

    v_dept_eng_id      BIGINT;
    v_dept_sales_id    BIGINT;
    v_dept_ops_id      BIGINT;
    v_dept_fin_id      BIGINT;

    v_emp_1_id         BIGINT;
    v_emp_2_id         BIGINT;
    v_emp_3_id         BIGINT;
    v_emp_4_id         BIGINT;

    v_po_1_id          BIGINT;
    v_po_2_id          BIGINT;
    v_pay_po_1_id      BIGINT;

    v_sale_1_id        BIGINT;
    v_sale_2_id        BIGINT;
    v_pay_sale_1_id    BIGINT;
    v_pay_sale_2_id    BIGINT;

    -- bcrypt hash for "BizFlow@2026"
    v_demo_pw_hash     CONSTANT VARCHAR(255) := '$2a$10$RPzptT1o7x.2bdFLQFsfC.Wdg8TgGkF1rBoE4C.otHvtKtrvRxu0i';
BEGIN
    -- Skip tenant seed if demo company already exists
    SELECT id INTO v_company_id
    FROM companies
    WHERE LOWER(slug) = 'bizflow-enterprise' AND deleted_at IS NULL;

    IF v_company_id IS NOT NULL THEN
        RAISE NOTICE 'Demo company "bizflow-enterprise" already exists (id=%). Skipping seed.', v_company_id;
        RETURN;
    END IF;

    -- 2.1 Company
    INSERT INTO companies (
        name, slug, legal_name, tax_id, email, phone, address,
        currency_code, default_tax_rate, timezone, fiscal_year_start_month,
        subscription_plan, subscription_status
    ) VALUES (
        'BizFlow Enterprise',
        'bizflow-enterprise',
        'BizFlow Enterprise Operations LLC',
        'US-EIN-84-2910442',
        'ops@bizflow-demo.local',
        '+1 (555) 210-8800',
        '500 Market Street, Suite 1400, San Francisco, CA 94105',
        'USD',
        8.50,
        'America/New_York',
        1,
        'enterprise',
        'active'
    )
    RETURNING id INTO v_company_id;

    -- 2.2 Roles
    INSERT INTO roles (company_id, name, slug, description, is_system)
    VALUES (v_company_id, 'Super Admin', 'super_admin', 'Full unrestricted access across all ERP modules and settings', TRUE)
    RETURNING id INTO v_role_super_id;

    INSERT INTO roles (company_id, name, slug, description, is_system)
    VALUES (v_company_id, 'Admin', 'admin', 'Manage operations, catalog, orders, HR, finance, and users', TRUE)
    RETURNING id INTO v_role_admin_id;

    INSERT INTO roles (company_id, name, slug, description, is_system)
    VALUES (v_company_id, 'Manager', 'manager', 'Review analytics, manage inventory, and approve sales/purchases', TRUE)
    RETURNING id INTO v_role_manager_id;

    INSERT INTO roles (company_id, name, slug, description, is_system)
    VALUES (v_company_id, 'Staff', 'staff', 'Create sales, manage customers, and perform permitted stock updates', TRUE)
    RETURNING id INTO v_role_staff_id;

    -- 2.3 Role Permissions
    -- Super Admin: all permissions
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_role_super_id, id FROM permissions;

    -- Admin: all permissions except roles:manage and settings:manage
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_role_admin_id, id FROM permissions
    WHERE code NOT IN ('roles:manage', 'settings:manage');

    -- Manager: operational read/write + reports + inventory adjust (no user/role/settings admin, no deletes)
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_role_manager_id, id FROM permissions
    WHERE code IN (
        'dashboard:read',
        'products:read', 'products:create', 'products:update',
        'categories:read', 'categories:create', 'categories:update',
        'inventory:read', 'inventory:adjust',
        'customers:read', 'customers:create', 'customers:update',
        'suppliers:read', 'suppliers:create', 'suppliers:update',
        'sales:read', 'sales:create', 'sales:update',
        'purchases:read', 'purchases:create', 'purchases:update',
        'employees:read', 'departments:read',
        'finance:read', 'finance:create',
        'reports:read', 'reports:export'
    );

    -- Staff: front-office sales, customer creation, product/inventory read
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_role_staff_id, id FROM permissions
    WHERE code IN (
        'dashboard:read',
        'products:read',
        'categories:read',
        'inventory:read',
        'customers:read', 'customers:create', 'customers:update',
        'sales:read', 'sales:create'
    );

    -- 2.4 Global Users (authentication identities) & Company Memberships
    INSERT INTO users (full_name, email, password_hash, phone, status, two_factor_enabled)
    VALUES ('Sarah Jenkins', 'sarah.jenkins@bizflow-demo.local', v_demo_pw_hash, '+1 (555) 210-8801', 'suspended', TRUE)
    RETURNING id INTO v_user_super_id;

    INSERT INTO users (full_name, email, password_hash, phone, status, two_factor_enabled)
    VALUES ('Marcus Vance', 'marcus.vance@bizflow-demo.local', v_demo_pw_hash, '+1 (555) 210-8802', 'suspended', TRUE)
    RETURNING id INTO v_user_admin_id;

    INSERT INTO users (full_name, email, password_hash, phone, status, two_factor_enabled)
    VALUES ('Elena Rostova', 'elena.rostova@bizflow-demo.local', v_demo_pw_hash, '+1 (555) 210-8803', 'suspended', FALSE)
    RETURNING id INTO v_user_manager_id;

    INSERT INTO users (full_name, email, password_hash, phone, status, two_factor_enabled)
    VALUES ('David Kim', 'david.kim@bizflow-demo.local', v_demo_pw_hash, '+1 (555) 210-8804', 'suspended', FALSE)
    RETURNING id INTO v_user_staff_id;

    -- Assign users to BizFlow Enterprise with company-scoped roles
    INSERT INTO company_memberships (user_id, company_id, role_id, status)
    VALUES
        (v_user_super_id,   v_company_id, v_role_super_id,   'active'),
        (v_user_admin_id,   v_company_id, v_role_admin_id,   'active'),
        (v_user_manager_id, v_company_id, v_role_manager_id, 'active'),
        (v_user_staff_id,   v_company_id, v_role_staff_id,   'active');

    -- Secondary demo company demonstrating multi-company membership (Marcus Vance belongs to both)
    INSERT INTO companies (
        name, slug, legal_name, tax_id, email, phone, address,
        currency_code, default_tax_rate, timezone, fiscal_year_start_month,
        subscription_plan, subscription_status
    ) VALUES (
        'BizFlow Logistics Annex',
        'bizflow-logistics-annex',
        'BizFlow Logistics Annex Inc.',
        'US-EIN-92-4410885',
        'dispatch@bizflow-annex.local',
        '+1 (555) 390-4100',
        '1800 Freight Way, Chicago, IL 60609',
        'USD',
        7.25,
        'America/Chicago',
        1,
        'growth',
        'active'
    )
    RETURNING id INTO v_company_2_id;

    INSERT INTO roles (company_id, name, slug, description, is_system)
    VALUES (v_company_2_id, 'Super Admin', 'super_admin', 'Full unrestricted access across all ERP modules and settings', TRUE)
    RETURNING id INTO v_role2_super_id;

    INSERT INTO roles (company_id, name, slug, description, is_system)
    VALUES (v_company_2_id, 'Admin', 'admin', 'Manage operations, catalog, orders, HR, finance, and users', TRUE)
    RETURNING id INTO v_role2_admin_id;

    INSERT INTO roles (company_id, name, slug, description, is_system)
    VALUES (v_company_2_id, 'Manager', 'manager', 'Review analytics, manage inventory, and approve sales/purchases', TRUE)
    RETURNING id INTO v_role2_manager_id;

    INSERT INTO roles (company_id, name, slug, description, is_system)
    VALUES (v_company_2_id, 'Staff', 'staff', 'Create sales, manage customers, and perform permitted stock updates', TRUE)
    RETURNING id INTO v_role2_staff_id;

    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_role2_super_id, id FROM permissions;

    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_role2_admin_id, id FROM permissions
    WHERE code NOT IN ('roles:manage', 'settings:manage');

    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_role2_manager_id, id FROM permissions
    WHERE code IN (
        'dashboard:read', 'products:read', 'products:create', 'products:update',
        'categories:read', 'inventory:read', 'inventory:adjust',
        'customers:read', 'suppliers:read', 'sales:read', 'purchases:read', 'reports:read'
    );

    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_role2_staff_id, id FROM permissions
    WHERE code IN ('dashboard:read', 'products:read', 'inventory:read', 'sales:read', 'sales:create');

    INSERT INTO company_memberships (user_id, company_id, role_id, status)
    VALUES (v_user_admin_id, v_company_2_id, v_role2_manager_id, 'active');

    -- 2.5 Categories
    INSERT INTO categories (company_id, name, code, description, status)
    VALUES (v_company_id, 'Office Furniture', 'CAT-FURN', 'Ergonomic chairs, standing desks, and workstations', 'active')
    RETURNING id INTO v_cat_furn_id;

    INSERT INTO categories (company_id, name, code, description, status)
    VALUES (v_company_id, 'Electronics', 'CAT-ELEC', 'Displays, laptops, and enterprise hardware', 'active')
    RETURNING id INTO v_cat_elec_id;

    INSERT INTO categories (company_id, name, code, description, status)
    VALUES (v_company_id, 'Peripherals & Accessories', 'CAT-ACC', 'Keyboards, docking stations, and desk accessories', 'active')
    RETURNING id INTO v_cat_acc_id;

    INSERT INTO categories (company_id, name, code, description, status)
    VALUES (v_company_id, 'Networking', 'CAT-NET', 'Routers, switches, and structured connectivity gear', 'active')
    RETURNING id INTO v_cat_net_id;

    -- 2.6 Products (final stock matches inventory_transactions below)
    INSERT INTO products (company_id, category_id, sku, name, description, unit, purchase_price, selling_price, stock_quantity, min_stock_level, status)
    VALUES (v_company_id, v_cat_furn_id, 'SKU-CHR-101', 'Ergonomic Mesh Chair', 'Breathable lumbar-support task chair with adjustable armrests', 'pcs', 145.00, 249.00, 45, 10, 'active')
    RETURNING id INTO v_prod_chair_id;

    INSERT INTO products (company_id, category_id, sku, name, description, unit, purchase_price, selling_price, stock_quantity, min_stock_level, status)
    VALUES (v_company_id, v_cat_furn_id, 'SKU-DSK-310', 'Standing Desk Converter Pro', 'Dual-tier pneumatic sit-stand workstation riser', 'pcs', 120.00, 199.00, 8, 10, 'active')
    RETURNING id INTO v_prod_desk_id;

    INSERT INTO products (company_id, category_id, sku, name, description, unit, purchase_price, selling_price, stock_quantity, min_stock_level, status)
    VALUES (v_company_id, v_cat_elec_id, 'SKU-MON-204', '27" 4K IPS Business Monitor', 'Ultra-thin bezel UHD display with USB-C power delivery', 'pcs', 260.00, 399.00, 26, 8, 'active')
    RETURNING id INTO v_prod_monitor_id;

    INSERT INTO products (company_id, category_id, sku, name, description, unit, purchase_price, selling_price, stock_quantity, min_stock_level, status)
    VALUES (v_company_id, v_cat_acc_id, 'SKU-KBD-115', 'Wireless Mechanical Keyboard', 'Low-profile tactile wireless keyboard with multi-host pairing', 'pcs', 52.00, 99.00, 40, 12, 'active')
    RETURNING id INTO v_prod_kbd_id;

    INSERT INTO products (company_id, category_id, sku, name, description, unit, purchase_price, selling_price, stock_quantity, min_stock_level, status)
    VALUES (v_company_id, v_cat_net_id, 'SKU-RTR-502', 'Enterprise Gigabit Router', 'Dual-WAN VPN security gateway for branch offices', 'pcs', 180.00, 289.00, 0, 5, 'active')
    RETURNING id INTO v_prod_router_id;

    INSERT INTO products (company_id, category_id, sku, name, description, unit, purchase_price, selling_price, stock_quantity, min_stock_level, status)
    VALUES (v_company_id, v_cat_acc_id, 'SKU-HUB-089', 'USB-C Multiport Dock', '11-in-1 aluminum hub with HDMI, Ethernet, and SD reader', 'pcs', 38.00, 79.00, 15, 10, 'active')
    RETURNING id INTO v_prod_hub_id;

    -- 2.7 Customers
    INSERT INTO customers (company_id, name, contact_person, email, phone, billing_address, payment_terms, credit_limit, status)
    VALUES (v_company_id, 'Summit Distributors LLC', 'Claire Bennett', 'accounts@summitdist.example', '+1 (555) 402-1190', '740 Industrial Pkwy, Suite 200, Chicago, IL 60607', 'net_30', 25000.00, 'active')
    RETURNING id INTO v_cust_summit_id;

    INSERT INTO customers (company_id, name, contact_person, email, phone, billing_address, payment_terms, credit_limit, status)
    VALUES (v_company_id, 'Apex Retail Group', 'Nathan Brooks', 'ap@apexretail.example', '+1 (555) 619-3340', '210 Commerce Way, Austin, TX 78701', 'net_15', 15000.00, 'active')
    RETURNING id INTO v_cust_apex_id;

    INSERT INTO customers (company_id, name, contact_person, email, phone, billing_address, payment_terms, credit_limit, status)
    VALUES (v_company_id, 'Horizon Tech Corp', 'Priya Patel', 'procurement@horizontech.example', '+1 (555) 782-9012', '88 Innovation Blvd, Seattle, WA 98109', 'due_on_receipt', 10000.00, 'active')
    RETURNING id INTO v_cust_horizon_id;

    -- 2.8 Suppliers
    INSERT INTO suppliers (company_id, company_name, contact_person, email, phone, address, payment_terms, status)
    VALUES (v_company_id, 'Global Office Supplies Inc.', 'Robert Chen', 'orders@globalofficesupplies.example', '+1 (555) 301-4420', '1200 Logistics Dr, Newark, NJ 07102', 'net_30', 'active')
    RETURNING id INTO v_sup_global_id;

    INSERT INTO suppliers (company_id, company_name, contact_person, email, phone, address, payment_terms, status)
    VALUES (v_company_id, 'Pacific Hardware Co.', 'Hannah Morales', 'sales@pacifichardware.example', '+1 (555) 890-7711', '455 Harbor Blvd, San Jose, CA 95112', 'net_30', 'active')
    RETURNING id INTO v_sup_pacific_id;

    -- 2.9 Departments & Employees
    INSERT INTO departments (company_id, name, code, description, location, status)
    VALUES (v_company_id, 'Engineering', 'DEPT-ENG', 'Product engineering and IT infrastructure', 'San Francisco HQ', 'active')
    RETURNING id INTO v_dept_eng_id;

    INSERT INTO departments (company_id, name, code, description, location, status)
    VALUES (v_company_id, 'Sales & Marketing', 'DEPT-SLS', 'Revenue operations, B2B accounts, and demand generation', 'New York Office', 'active')
    RETURNING id INTO v_dept_sales_id;

    INSERT INTO departments (company_id, name, code, description, location, status)
    VALUES (v_company_id, 'Operations', 'DEPT-OPS', 'Warehouse fulfillment, procurement, and logistics', 'Chicago Hub', 'active')
    RETURNING id INTO v_dept_ops_id;

    INSERT INTO departments (company_id, name, code, description, location, status)
    VALUES (v_company_id, 'Finance & HR', 'DEPT-FIN', 'Accounting, payroll, compliance, and people operations', 'San Francisco HQ', 'active')
    RETURNING id INTO v_dept_fin_id;

    INSERT INTO employees (company_id, department_id, user_id, employee_code, full_name, email, phone, designation, employment_type, salary, hire_date, location, status)
    VALUES (v_company_id, v_dept_fin_id, v_user_super_id, 'EMP-0101', 'Sarah Jenkins', 'sarah.jenkins@bizflow-demo.local', '+1 (555) 210-8801', 'Chief Operations Officer', 'full_time', 148000.00, '2023-03-15', 'San Francisco HQ', 'active')
    RETURNING id INTO v_emp_1_id;

    INSERT INTO employees (company_id, department_id, user_id, employee_code, full_name, email, phone, designation, employment_type, salary, hire_date, location, status)
    VALUES (v_company_id, v_dept_eng_id, v_user_admin_id, 'EMP-0102', 'Marcus Vance', 'marcus.vance@bizflow-demo.local', '+1 (555) 210-8802', 'Systems & ERP Administrator', 'full_time', 118000.00, '2023-08-01', 'San Francisco HQ', 'active')
    RETURNING id INTO v_emp_2_id;

    INSERT INTO employees (company_id, department_id, user_id, employee_code, full_name, email, phone, designation, employment_type, salary, hire_date, location, status)
    VALUES (v_company_id, v_dept_ops_id, v_user_manager_id, 'EMP-0103', 'Elena Rostova', 'elena.rostova@bizflow-demo.local', '+1 (555) 210-8803', 'Warehouse & Inventory Manager', 'full_time', 96000.00, '2024-01-10', 'Chicago Hub', 'active')
    RETURNING id INTO v_emp_3_id;

    INSERT INTO employees (company_id, department_id, user_id, employee_code, full_name, email, phone, designation, employment_type, salary, hire_date, location, status)
    VALUES (v_company_id, v_dept_sales_id, v_user_staff_id, 'EMP-0104', 'David Kim', 'david.kim@bizflow-demo.local', '+1 (555) 210-8804', 'Account Executive', 'full_time', 78000.00, '2024-06-17', 'New York Office', 'active')
    RETURNING id INTO v_emp_4_id;

    UPDATE departments SET manager_employee_id = v_emp_2_id WHERE id = v_dept_eng_id;
    UPDATE departments SET manager_employee_id = v_emp_4_id WHERE id = v_dept_sales_id;
    UPDATE departments SET manager_employee_id = v_emp_3_id WHERE id = v_dept_ops_id;
    UPDATE departments SET manager_employee_id = v_emp_1_id WHERE id = v_dept_fin_id;

    -- 2.10 Opening Stock Ledger Entries
    INSERT INTO inventory_transactions (company_id, product_id, created_by, transaction_type, quantity_change, quantity_before, quantity_after, reference_type, reference_code, warehouse_location, notes)
    VALUES
        (v_company_id, v_prod_chair_id,   v_user_manager_id, 'opening_stock', 30, 0, 30, 'opening_balance', 'OPEN-2026-001', 'Main Warehouse', 'Initial inventory count'),
        (v_company_id, v_prod_desk_id,    v_user_manager_id, 'opening_stock', 15, 0, 15, 'opening_balance', 'OPEN-2026-002', 'Main Warehouse', 'Initial inventory count'),
        (v_company_id, v_prod_monitor_id, v_user_manager_id, 'opening_stock', 20, 0, 20, 'opening_balance', 'OPEN-2026-003', 'Main Warehouse', 'Initial inventory count'),
        (v_company_id, v_prod_kbd_id,     v_user_manager_id, 'opening_stock', 40, 0, 40, 'opening_balance', 'OPEN-2026-004', 'Main Warehouse', 'Initial inventory count'),
        (v_company_id, v_prod_router_id,  v_user_manager_id, 'opening_stock',  4, 0,  4, 'opening_balance', 'OPEN-2026-005', 'Main Warehouse', 'Initial inventory count'),
        (v_company_id, v_prod_hub_id,     v_user_manager_id, 'opening_stock', 18, 0, 18, 'opening_balance', 'OPEN-2026-006', 'Main Warehouse', 'Initial inventory count');

    -- Manual stock adjustment out on USB-C Multiport Dock (18 -> 15)
    INSERT INTO inventory_transactions (company_id, product_id, created_by, transaction_type, quantity_change, quantity_before, quantity_after, reference_type, reference_code, warehouse_location, notes)
    VALUES (v_company_id, v_prod_hub_id, v_user_manager_id, 'damage_out', -3, 18, 15, 'manual_adjustment', 'ADJ-2026-0001', 'Main Warehouse', 'Damaged packaging write-off during Q4 cycle count');

    -- 2.11 Purchases
    -- PO-2026-0412: Received & Paid
    INSERT INTO purchases (
        company_id, supplier_id, created_by, po_number, order_date, expected_date, received_at,
        warehouse_location, subtotal, discount_amount, tax_amount, grand_total, paid_amount,
        payment_status, purchase_status, notes
    ) VALUES (
        v_company_id, v_sup_global_id, v_user_manager_id, 'PO-2026-0412', CURRENT_DATE - 14, CURRENT_DATE - 7, NOW() - INTERVAL '7 days',
        'Main Warehouse', 5500.00, 0.00, 0.00, 5500.00, 5500.00,
        'paid', 'received', 'Quarterly furniture & display replenishment'
    )
    RETURNING id INTO v_po_1_id;

    INSERT INTO purchase_items (company_id, purchase_id, product_id, product_name, sku, quantity, received_quantity, unit_cost, line_total)
    VALUES
        (v_company_id, v_po_1_id, v_prod_chair_id,   'Ergonomic Mesh Chair',        'SKU-CHR-101', 20, 20, 145.00, 2900.00),
        (v_company_id, v_po_1_id, v_prod_monitor_id, '27" 4K IPS Business Monitor', 'SKU-MON-204', 10, 10, 260.00, 2600.00);

    INSERT INTO inventory_transactions (company_id, product_id, created_by, transaction_type, quantity_change, quantity_before, quantity_after, reference_type, reference_id, reference_code, warehouse_location, notes)
    VALUES
        (v_company_id, v_prod_chair_id,   v_user_manager_id, 'purchase_in', 20, 30, 50, 'purchase', v_po_1_id, 'PO-2026-0412', 'Main Warehouse', 'Received PO-2026-0412'),
        (v_company_id, v_prod_monitor_id, v_user_manager_id, 'purchase_in', 10, 20, 30, 'purchase', v_po_1_id, 'PO-2026-0412', 'Main Warehouse', 'Received PO-2026-0412');

    INSERT INTO payments (company_id, payment_number, payment_type, purchase_id, amount, payment_method, payment_date, reference_number, status, notes, recorded_by)
    VALUES (v_company_id, 'PAY-2026-0001', 'purchase_payout', v_po_1_id, 5500.00, 'bank_transfer', NOW() - INTERVAL '6 days', 'ACH-884120', 'completed', 'Full settlement for PO-2026-0412', v_user_admin_id)
    RETURNING id INTO v_pay_po_1_id;

    INSERT INTO expenses (company_id, expense_number, category, title, vendor_name, supplier_id, payment_id, amount, expense_date, payment_method, reference_number, status, recorded_by)
    VALUES (v_company_id, 'EXP-2026-0001', 'Inventory Purchase', 'Stock Replenishment PO-2026-0412', 'Global Office Supplies Inc.', v_sup_global_id, v_pay_po_1_id, 5500.00, CURRENT_DATE - 6, 'bank_transfer', 'ACH-884120', 'paid', v_user_admin_id);

    -- PO-2026-0413: Ordered (in transit, awaiting receipt)
    INSERT INTO purchases (
        company_id, supplier_id, created_by, po_number, order_date, expected_date,
        warehouse_location, subtotal, discount_amount, tax_amount, grand_total, paid_amount,
        payment_status, purchase_status, notes
    ) VALUES (
        v_company_id, v_sup_pacific_id, v_user_manager_id, 'PO-2026-0413', CURRENT_DATE - 2, CURRENT_DATE + 5,
        'Main Warehouse', 3900.00, 0.00, 0.00, 3900.00, 0.00,
        'pending', 'ordered', 'Emergency restock for routers and standing desks'
    )
    RETURNING id INTO v_po_2_id;

    INSERT INTO purchase_items (company_id, purchase_id, product_id, product_name, sku, quantity, received_quantity, unit_cost, line_total)
    VALUES
        (v_company_id, v_po_2_id, v_prod_router_id, 'Enterprise Gigabit Router',   'SKU-RTR-502', 15, 0, 180.00, 2700.00),
        (v_company_id, v_po_2_id, v_prod_desk_id,   'Standing Desk Converter Pro', 'SKU-DSK-310', 10, 0, 120.00, 1200.00);

    -- 2.12 Sales
    -- INV-2026-1048: Completed & Paid
    INSERT INTO sales (
        company_id, customer_id, created_by, invoice_number, sale_date, due_date, payment_terms,
        subtotal, discount_amount, tax_rate, tax_amount, grand_total, paid_amount,
        payment_status, order_status, notes
    ) VALUES (
        v_company_id, v_cust_summit_id, v_user_staff_id, 'INV-2026-1048', CURRENT_DATE - 5, CURRENT_DATE + 25, 'net_30',
        1643.00, 43.00, 8.50, 136.00, 1736.00, 1736.00,
        'paid', 'completed', 'Q4 office workstation order'
    )
    RETURNING id INTO v_sale_1_id;

    INSERT INTO sale_items (company_id, sale_id, product_id, product_name, sku, quantity, unit_price, discount_amount, line_total)
    VALUES
        (v_company_id, v_sale_1_id, v_prod_chair_id, 'Ergonomic Mesh Chair',        'SKU-CHR-101', 5, 249.00, 0.00, 1245.00),
        (v_company_id, v_sale_1_id, v_prod_desk_id,  'Standing Desk Converter Pro', 'SKU-DSK-310', 2, 199.00, 0.00,  398.00);

    INSERT INTO inventory_transactions (company_id, product_id, created_by, transaction_type, quantity_change, quantity_before, quantity_after, reference_type, reference_id, reference_code, warehouse_location, notes)
    VALUES
        (v_company_id, v_prod_chair_id, v_user_staff_id, 'sale_out', -5, 50, 45, 'sale', v_sale_1_id, 'INV-2026-1048', 'Main Warehouse', 'Fulfilled INV-2026-1048'),
        (v_company_id, v_prod_desk_id,  v_user_staff_id, 'sale_out', -2, 15, 13, 'sale', v_sale_1_id, 'INV-2026-1048', 'Main Warehouse', 'Fulfilled INV-2026-1048');

    INSERT INTO payments (company_id, payment_number, payment_type, sale_id, amount, payment_method, payment_date, reference_number, status, notes, recorded_by)
    VALUES (v_company_id, 'PAY-2026-0002', 'sale_receipt', v_sale_1_id, 1736.00, 'card', NOW() - INTERVAL '5 days', 'CH-992104', 'completed', 'Paid via corporate card', v_user_staff_id)
    RETURNING id INTO v_pay_sale_1_id;

    INSERT INTO income (company_id, income_number, category, title, source_name, sale_id, payment_id, amount, income_date, payment_method, reference_number, status, recorded_by)
    VALUES (v_company_id, 'INC-2026-0001', 'Sales Revenue', 'Invoice Payment INV-2026-1048', 'Summit Distributors LLC', v_sale_1_id, v_pay_sale_1_id, 1736.00, CURRENT_DATE - 5, 'card', 'CH-992104', 'received', v_user_staff_id);

    -- INV-2026-1049: Completed & Partial Payment (Customer owes 2065.50)
    INSERT INTO sales (
        company_id, customer_id, created_by, invoice_number, sale_date, due_date, payment_terms,
        subtotal, discount_amount, tax_rate, tax_amount, grand_total, paid_amount,
        payment_status, order_status, notes
    ) VALUES (
        v_company_id, v_cust_apex_id, v_user_staff_id, 'INV-2026-1049', CURRENT_DATE - 1, CURRENT_DATE + 14, 'net_15',
        3747.00, 0.00, 8.50, 318.50, 4065.50, 2000.00,
        'partial', 'completed', '50% deposit collected upon dispatch'
    )
    RETURNING id INTO v_sale_2_id;

    INSERT INTO sale_items (company_id, sale_id, product_id, product_name, sku, quantity, unit_price, discount_amount, line_total)
    VALUES
        (v_company_id, v_sale_2_id, v_prod_desk_id,    'Standing Desk Converter Pro', 'SKU-DSK-310', 5, 199.00, 0.00,  995.00),
        (v_company_id, v_sale_2_id, v_prod_monitor_id, '27" 4K IPS Business Monitor', 'SKU-MON-204', 4, 399.00, 0.00, 1596.00),
        (v_company_id, v_sale_2_id, v_prod_router_id,  'Enterprise Gigabit Router',   'SKU-RTR-502', 4, 289.00, 0.00, 1156.00);

    INSERT INTO inventory_transactions (company_id, product_id, created_by, transaction_type, quantity_change, quantity_before, quantity_after, reference_type, reference_id, reference_code, warehouse_location, notes)
    VALUES
        (v_company_id, v_prod_desk_id,    v_user_staff_id, 'sale_out', -5, 13,  8, 'sale', v_sale_2_id, 'INV-2026-1049', 'Main Warehouse', 'Fulfilled INV-2026-1049'),
        (v_company_id, v_prod_monitor_id, v_user_staff_id, 'sale_out', -4, 30, 26, 'sale', v_sale_2_id, 'INV-2026-1049', 'Main Warehouse', 'Fulfilled INV-2026-1049'),
        (v_company_id, v_prod_router_id,  v_user_staff_id, 'sale_out', -4,  4,  0, 'sale', v_sale_2_id, 'INV-2026-1049', 'Main Warehouse', 'Fulfilled INV-2026-1049');

    INSERT INTO payments (company_id, payment_number, payment_type, sale_id, amount, payment_method, payment_date, reference_number, status, notes, recorded_by)
    VALUES (v_company_id, 'PAY-2026-0003', 'sale_receipt', v_sale_2_id, 2000.00, 'bank_transfer', NOW() - INTERVAL '1 day', 'WIRE-77102', 'completed', 'Initial 50% deposit', v_user_staff_id)
    RETURNING id INTO v_pay_sale_2_id;

    INSERT INTO income (company_id, income_number, category, title, source_name, sale_id, payment_id, amount, income_date, payment_method, reference_number, status, recorded_by)
    VALUES (v_company_id, 'INC-2026-0002', 'Sales Revenue', 'Partial Payment INV-2026-1049', 'Apex Retail Group', v_sale_2_id, v_pay_sale_2_id, 2000.00, CURRENT_DATE - 1, 'bank_transfer', 'WIRE-77102', 'received', v_user_staff_id);

    -- 2.13 Operating Expenses
    INSERT INTO expenses (company_id, expense_number, category, title, vendor_name, amount, expense_date, payment_method, reference_number, status, notes, recorded_by)
    VALUES
        (v_company_id, 'EXP-2026-0002', 'Rent & Utilities', 'Chicago Warehouse Lease — Monthly', 'Midwest Industrial Realty', 2400.00, CURRENT_DATE - 10, 'bank_transfer', 'ACH-884010', 'paid', 'Monthly distribution center lease', v_user_admin_id),
        (v_company_id, 'EXP-2026-0003', 'Software', 'Cloud Hosting & Database Infrastructure', 'Render & Cloud Services', 195.00, CURRENT_DATE - 3, 'card', 'VISA-4412', 'paid', 'Monthly production infrastructure', v_user_admin_id);

    -- 2.14 Activity Logs
    INSERT INTO activity_logs (company_id, user_id, action, entity_type, entity_id, description, new_values)
    VALUES
        (v_company_id, v_user_manager_id, 'purchase.received', 'purchase', v_po_1_id, 'Received PO-2026-0412 from Global Office Supplies Inc. (30 units added to stock)', '{"poNumber":"PO-2026-0412","grandTotal":5500.00}'::jsonb),
        (v_company_id, v_user_staff_id,   'sale.created',      'sale',     v_sale_1_id, 'Created paid sales invoice INV-2026-1048 for Summit Distributors LLC ($1,736.00)', '{"invoiceNumber":"INV-2026-1048","grandTotal":1736.00}'::jsonb),
        (v_company_id, v_user_staff_id,   'sale.created',      'sale',     v_sale_2_id, 'Created sales invoice INV-2026-1049 for Apex Retail Group ($4,065.50; $2,000.00 paid)', '{"invoiceNumber":"INV-2026-1049","grandTotal":4065.50}'::jsonb),
        (v_company_id, v_user_manager_id, 'inventory.adjusted', 'product', v_prod_hub_id, 'Adjusted USB-C Multiport Dock stock by -3 (damaged packaging write-off)', '{"sku":"SKU-HUB-089","delta":-3}'::jsonb);
END $$;

-- Keep demo login credentials synchronized with the seed password.
UPDATE users
SET password_hash = '$2a$10$RPzptT1o7x.2bdFLQFsfC.Wdg8TgGkF1rBoE4C.otHvtKtrvRxu0i',
    status = 'suspended',
    deleted_at = NULL
WHERE LOWER(email) IN (
    'sarah.jenkins@bizflow-demo.local',
    'marcus.vance@bizflow-demo.local',
    'elena.rostova@bizflow-demo.local',
    'david.kim@bizflow-demo.local'
);

-- Public demo access is intentionally separate from owner/admin credentials.
DO $$
DECLARE
    v_company_id BIGINT;
    v_role_id BIGINT;
    v_user_id BIGINT;
BEGIN
    SELECT id INTO v_company_id
    FROM companies
    WHERE slug = 'bizflow-enterprise' AND deleted_at IS NULL;

    IF v_company_id IS NULL THEN
        RAISE EXCEPTION 'Cannot create public demo access before BizFlow Enterprise is seeded.';
    END IF;

    INSERT INTO roles (company_id, name, slug, description, is_system)
    VALUES (
        v_company_id,
        'Public Demo',
        'public_demo',
        'Interactive access to sample business data without user, role, settings, salary, or delete permissions',
        TRUE
    )
    ON CONFLICT (company_id, slug)
    DO UPDATE SET description = EXCLUDED.description, is_system = TRUE
    RETURNING id INTO v_role_id;

    DELETE FROM role_permissions WHERE role_id = v_role_id;
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_role_id, id
    FROM permissions
    WHERE code IN (
        'dashboard:read',
        'products:read', 'products:create', 'products:update',
        'categories:read', 'categories:create', 'categories:update',
        'inventory:read', 'inventory:adjust',
        'customers:read', 'customers:create', 'customers:update',
        'suppliers:read', 'suppliers:create', 'suppliers:update',
        'sales:read', 'sales:create', 'sales:update',
        'purchases:read', 'purchases:create', 'purchases:update',
        'employees:read',
        'departments:read',
        'finance:read', 'finance:create', 'finance:update',
        'reports:read', 'reports:export'
    );

    SELECT id INTO v_user_id
    FROM users
    WHERE LOWER(email) = 'demo@bizflow-demo.local' AND deleted_at IS NULL;

    IF v_user_id IS NULL THEN
        INSERT INTO users (full_name, email, password_hash, status, two_factor_enabled)
        VALUES (
            'BizFlow Demo',
            'demo@bizflow-demo.local',
            '$2a$10$iefQPqZkHOk/SCKPjEDDqeO7MQ6xpmOloJRc7x7Ot3fhFCkg/IqXe',
            'active',
            FALSE
        )
        RETURNING id INTO v_user_id;
    ELSE
        UPDATE users
        SET full_name = 'BizFlow Demo',
            password_hash = '$2a$10$iefQPqZkHOk/SCKPjEDDqeO7MQ6xpmOloJRc7x7Ot3fhFCkg/IqXe',
            status = 'active',
            deleted_at = NULL
        WHERE id = v_user_id;
    END IF;

    INSERT INTO company_memberships (user_id, company_id, role_id, status)
    VALUES (v_user_id, v_company_id, v_role_id, 'active')
    ON CONFLICT (user_id, company_id)
    DO UPDATE SET role_id = EXCLUDED.role_id, status = 'active';
END $$;

COMMIT;
