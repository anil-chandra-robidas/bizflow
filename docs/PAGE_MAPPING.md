# BizFlow ERP — Page & Route Mapping

This document maps all **41 exported Google Stitch HTML pages** in `D:\BizFlow\design-reference` to React Router v6 routes, React page components, Redux/API data sources, and required RBAC permissions.

---

## 1. Public / Authentication Routes (`AuthLayout`)

| Stitch Folder & Page | React Route | React Page Component | Backend API Endpoint(s) | Access |
|---|---|---|---|---|
| `a1._bizflow_login` | `/login` | `features/auth/pages/LoginPage.jsx` | `POST /api/auth/login` | Public (redirect to `/dashboard` if authenticated) |
| `a2._bizflow_register` | `/register` | `features/auth/pages/RegisterPage.jsx` | `POST /api/auth/register` | Public |
| `a3._bizflow_forgot_password` | `/forgot-password` | `features/auth/pages/ForgotPasswordPage.jsx` | `POST /api/auth/forgot-password` | Public |
| `a4._bizflow_reset_password` | `/reset-password` | `features/auth/pages/ResetPasswordPage.jsx` | `POST /api/auth/reset-password` | Public (requires `?token=`) |

---

## 2. Authenticated ERP Routes (`AppShell` Layout)

| # | Stitch Folder & Page | React Route | React Page Component | Backend API Endpoint(s) | Permission Key |
|---|---|---|---|---|---|
| 5 | `b1._bizflow_analytics_dashboard` | `/dashboard` (and `/` redirect) | `features/dashboard/pages/DashboardPage.jsx` | `GET /api/dashboard/summary`, `/sales-analytics`, `/recent-activities` | `dashboard:read` |
| 6 | `c1._bizflow_product_list` | `/products` | `features/products/pages/ProductListPage.jsx` | `GET /api/products`, `GET /api/categories`, `DELETE /api/products/:id` | `products:read` |
| 7 | `c2._bizflow_add_product` | `/products/new` | `features/products/pages/ProductFormPage.jsx` | `POST /api/products`, `GET /api/categories` | `products:create` |
| 8 | `c3._bizflow_edit_product` | `/products/:id/edit` | `features/products/pages/ProductFormPage.jsx` | `GET /api/products/:id`, `PUT /api/products/:id`, `DELETE /api/products/:id` | `products:update` |
| 9 | `c4._bizflow_product_details` | `/products/:id` | `features/products/pages/ProductDetailsPage.jsx` | `GET /api/products/:id`, `GET /api/inventory/transactions?productId=:id` | `products:read` |
| 10 | `d1._bizflow_category_management` | `/categories` | `features/categories/pages/CategoryManagementPage.jsx` | `GET/POST /api/categories`, `PUT/DELETE /api/categories/:id` | `categories:read` |
| 11 | `e1._bizflow_inventory_overview` | `/inventory` | `features/inventory/pages/InventoryOverviewPage.jsx` | `GET /api/inventory`, `GET /api/inventory/transactions` | `inventory:read` |
| 12 | `e2._bizflow_stock_adjustment` | `/inventory/adjust` | `features/inventory/pages/StockAdjustmentPage.jsx` | `GET /api/products`, `POST /api/inventory/adjustments` | `inventory:adjust` |
| 13 | `e3._bizflow_low_stock_alerts` | `/inventory/low-stock` | `features/inventory/pages/LowStockAlertsPage.jsx` | `GET /api/inventory?lowStock=true` | `inventory:read` |
| 14 | `f1._bizflow_customer_list` | `/customers` | `features/customers/pages/CustomerListPage.jsx` | `GET /api/customers`, `DELETE /api/customers/:id` | `customers:read` |
| 15 | `f2._bizflow_add_customer` | `/customers/new` (+ `/customers/:id/edit`) | `features/customers/pages/CustomerFormPage.jsx` | `POST /api/customers`, `GET/PUT /api/customers/:id` | `customers:create` / `customers:update` |
| 16 | `f3._bizflow_customer_details` | `/customers/:id` | `features/customers/pages/CustomerDetailsPage.jsx` | `GET /api/customers/:id` | `customers:read` |
| 17 | `g1._bizflow_supplier_list` | `/suppliers` | `features/suppliers/pages/SupplierListPage.jsx` | `GET /api/suppliers`, `POST /api/suppliers`, `DELETE /api/suppliers/:id` | `suppliers:read` |
| 18 | `g2._bizflow_supplier_details` | `/suppliers/:id` | `features/suppliers/pages/SupplierDetailsPage.jsx` | `GET /api/suppliers/:id`, `PUT /api/suppliers/:id` | `suppliers:read` |
| 19 | `h1._bizflow_sales_overview` | `/sales` | `features/sales/pages/SalesOverviewPage.jsx` | `GET /api/sales?summary=true`, `GET /api/sales` | `sales:read` |
| 20 | `h2._bizflow_sales_list` | `/sales/list` | `features/sales/pages/SalesListPage.jsx` | `GET /api/sales` | `sales:read` |
| 21 | `h3._bizflow_create_new_sale` | `/sales/new` | `features/sales/pages/CreateSalePage.jsx` | `GET /api/customers`, `GET /api/products`, `POST /api/sales` | `sales:create` |
| 22 | `h4._bizflow_sale_details` | `/sales/:id` | `features/sales/pages/SaleDetailsPage.jsx` | `GET /api/sales/:id`, `PATCH /api/sales/:id/status`, `POST /api/sales/:id/payments` | `sales:read` |
| 23 | `h5._bizflow_invoice_preview` | `/sales/:id/invoice` | `features/sales/pages/InvoicePreviewPage.jsx` | `GET /api/sales/:id/invoice` | `sales:read` |
| 24 | `i1._bizflow_purchase_overview` | `/purchases` | `features/purchases/pages/PurchaseOverviewPage.jsx` | `GET /api/purchases?summary=true`, `GET /api/purchases` | `purchases:read` |
| 25 | `i2._bizflow_purchase_orders` | `/purchases/list` | `features/purchases/pages/PurchaseOrdersPage.jsx` | `GET /api/purchases` | `purchases:read` |
| 26 | `i3._bizflow_create_purchase_order` | `/purchases/new` | `features/purchases/pages/CreatePurchasePage.jsx` | `GET /api/suppliers`, `GET /api/products`, `POST /api/purchases` | `purchases:create` |
| 27 | `i4._bizflow_purchase_order_details` | `/purchases/:id` | `features/purchases/pages/PurchaseDetailsPage.jsx` | `GET /api/purchases/:id`, `PATCH /api/purchases/:id/receive`, `POST /api/purchases/:id/payments` | `purchases:read` |
| 28 | `j1._bizflow_employee_directory` | `/employees` | `features/employees/pages/EmployeeDirectoryPage.jsx` | `GET /api/employees`, `GET /api/departments` | `employees:read` |
| 29 | `j2._bizflow_add_employee` | `/employees/new` (+ `/employees/:id/edit`) | `features/employees/pages/EmployeeFormPage.jsx` | `POST /api/employees`, `GET/PUT /api/employees/:id`, `GET /api/departments` | `employees:create` / `employees:update` |
| 30 | `j3._bizflow_employee_profile` | `/employees/:id` | `features/employees/pages/EmployeeProfilePage.jsx` | `GET /api/employees/:id` | `employees:read` |
| 31 | `k1._bizflow_departments` | `/departments` | `features/departments/pages/DepartmentsPage.jsx` | `GET/POST /api/departments`, `PUT/DELETE /api/departments/:id` | `departments:read` |
| 32 | `k2._bizflow_department_details` | `/departments/:id` | `features/departments/pages/DepartmentDetailsPage.jsx` | `GET /api/departments/:id` | `departments:read` |
| 33 | `l1._bizflow_finance_overview` | `/finance` | `features/finance/pages/FinanceOverviewPage.jsx` | `GET /api/finance/summary`, `GET /api/finance/transactions` | `finance:read` |
| 34 | `l2._bizflow_expense_tracking` | `/finance/expenses` | `features/finance/pages/ExpenseTrackingPage.jsx` | `GET/POST /api/finance/expenses`, `PUT/DELETE /api/finance/expenses/:id` | `finance:read` |
| 35 | `l3._bizflow_general_ledger` | `/finance/ledger` | `features/finance/pages/GeneralLedgerPage.jsx` | `GET /api/finance/transactions`, `GET /api/finance/income`, `POST /api/finance/income` | `finance:read` |
| 36 | `m1._bizflow_reports_analytics` | `/reports` | `features/reports/pages/ReportsHubPage.jsx` | `GET /api/reports/sales`, `/inventory`, `/finance`, `/purchases`, `/customers` | `reports:read` |
| 37 | `m2._bizflow_sales_performance_report` | `/reports/sales` (+ `/reports/:type`) | `features/reports/pages/ReportDetailPage.jsx` | `GET /api/reports/:type?startDate=&endDate=&format=csv` | `reports:read` |
| 38 | `n1._bizflow_user_management` | `/users` | `features/users/pages/UserManagementPage.jsx` | `GET/POST /api/users`, `PUT/DELETE /api/users/:id`, `GET /api/roles` | `users:manage` |
| 39 | `n2._bizflow_roles_permissions` | `/users/roles` | `features/users/pages/RolesPermissionsPage.jsx` | `GET /api/roles`, `GET /api/permissions`, `PUT /api/roles/:id/permissions` | `roles:manage` |
| 40 | `o1._bizflow_general_settings` | `/settings` | `features/settings/pages/GeneralSettingsPage.jsx` | `GET/PUT /api/settings/company`, `PUT /api/settings/profile` | `settings:manage` (profile open to all authenticated) |
| 41 | `o2._bizflow_billing_subscription` | `/settings/billing` | `features/settings/pages/BillingSubscriptionPage.jsx` | `GET /api/settings/company` (plan/seat usage derived from `users` count) | `settings:manage` |

---

## 3. Navigation Hierarchy (Sidebar Mapping)

The 14 sidebar items present in `b1`–`o2` map directly to the primary route prefixes:

1. `Dashboard` (`dashboard`) $\to$ `/dashboard`
2. `Products` (`inventory_2`) $\to$ `/products` (active for `/products*`)
3. `Categories` (`category`) $\to$ `/categories`
4. `Inventory` (`warehouse`) $\to$ `/inventory` (active for `/inventory*`)
5. `Customers` (`groups`) $\to$ `/customers` (active for `/customers*`)
6. `Suppliers` (`local_shipping`) $\to$ `/suppliers` (active for `/suppliers*`)
7. `Sales` (`point_of_sale`) $\to$ `/sales` (active for `/sales*`)
8. `Purchases` (`shopping_cart`) $\to$ `/purchases` (active for `/purchases*`)
9. `Employees` (`badge`) $\to$ `/employees` (active for `/employees*`)
10. `Departments` (`apartment`) $\to$ `/departments` (active for `/departments*`)
11. `Finance` (`account_balance`) $\to$ `/finance` (active for `/finance*`)
12. `Reports` (`bar_chart`) $\to$ `/reports` (active for `/reports*`)
13. `User Management` (`manage_accounts`) $\to$ `/users` (active for `/users*`, permission-gated)
14. `Settings` (`settings`) $\to$ `/settings` (active for `/settings*`)
