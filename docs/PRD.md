# BizFlow – Enterprise ERP Management System

**Product Type:** Multi-module Business Management Software  
**Version:** 1.0  
**Target:** Small and Medium-sized Businesses  
**Platform:** Web Application  
**Architecture:** Full Stack Application

## 1. Product Overview

BizFlow is a modern Enterprise Resource Planning (ERP) application designed to help businesses manage their daily operations from a single platform.

The system will integrate inventory, sales, purchases, customers, suppliers, employees, finance and reporting.

The goal is to build a production-style ERP application with secure authentication, role-based access control, relational database management and real-time business data.

## 2. Business Objectives

- Centralize business operations.
- Reduce manual data entry.
- Track inventory and stock movements.
- Manage sales and purchases.
- Monitor business revenue and expenses.
- Improve employee and supplier management.
- Generate business reports.
- Provide secure access to business data.

## 3. User Roles

### Super Admin
- Full system access.
- Manage users and permissions.
- Manage company settings.
- View all business reports.

### Admin
- Manage products, customers and suppliers.
- Manage sales and purchases.
- Access financial reports.
- Manage employees.

### Manager
- View business analytics.
- Manage assigned departments.
- Review sales and inventory.
- Approve selected operations.

### Staff
- View assigned information.
- Create sales and customer records.
- Perform permitted inventory operations.

## 4. Functional Requirements

### A. Authentication & Authorization

- Login with email and password.
- Secure password hashing using bcrypt.
- JWT-based authentication.
- Protected frontend routes.
- Role-based authorization.
- Logout.
- Forgot password and reset password workflow.
- Login validation and error handling.

### B. Dashboard

Display:
- Total Revenue.
- Total Expenses.
- Net Profit.
- Total Sales.
- Total Products.
- Total Customers.
- Low Stock Products.
- Monthly Revenue Chart.
- Sales Performance Chart.
- Recent Transactions.
- Recent Orders.
- Recent Activities.

Dashboard data must come from PostgreSQL through backend APIs.

### C. Product Management

- Create products.
- Update products.
- Delete products.
- View product details.
- Search products.
- Filter by category.
- Manage SKU.
- Manage selling price and purchase price.
- Set minimum stock level.
- Product status management.

### D. Category Management

- Create categories.
- Update categories.
- Delete categories.
- Assign products to categories.
- Search and filter categories.

### E. Inventory Management

- View current stock.
- Stock in.
- Stock out.
- Stock adjustment.
- Low stock alerts.
- Inventory transaction history.
- Track stock movements.
- Prevent negative stock.

### F. Customer Management

- Add customers.
- Edit customer information.
- Delete customers.
- Customer details.
- Contact information.
- Customer purchase history.
- Customer outstanding balance.

### G. Supplier Management

- Add suppliers.
- Edit supplier details.
- Supplier contact information.
- Supplier purchase history.
- Outstanding supplier payments.

### H. Sales Management

- Create sales orders.
- Select customers.
- Add multiple products.
- Calculate subtotal.
- Apply discounts.
- Calculate tax.
- Calculate grand total.
- Record payment status.
- Generate invoice.
- Update order status.
- View sales history.

### I. Purchase Management

- Create purchase orders.
- Select suppliers.
- Add multiple products.
- Record purchase quantity.
- Calculate purchase amount.
- Track supplier payments.
- Update purchase status.
- Automatically increase inventory after receiving stock.

### J. Employee Management

- Add employees.
- Edit employee information.
- Employee profile.
- Department assignment.
- Job designation.
- Employee status.
- Employee directory.

### K. Finance Management

- Income management.
- Expense management.
- Transaction history.
- Payment tracking.
- Expense categories.
- Profit and loss summary.
- Monthly financial reports.

### L. Reports & Analytics

- Daily sales reports.
- Monthly sales reports.
- Product performance.
- Inventory reports.
- Purchase reports.
- Customer reports.
- Income and expense reports.
- Date range filtering.
- Export reports to CSV.

### M. Settings

- Company information.
- Company logo.
- Profile settings.
- User management.
- Roles and permissions.
- Currency settings.
- Tax settings.
- Notification preferences.

## 5. Database Requirements

Use PostgreSQL with native SQL queries through the Node.js `pg` package.

No Prisma, Sequelize or other ORM.

Required database tables:

1. companies
2. users
3. roles
4. permissions
5. role_permissions
6. categories
7. products
8. customers
9. suppliers
10. employees
11. departments
12. sales
13. sale_items
14. purchases
15. purchase_items
16. inventory_transactions
17. payments
18. expenses
19. income
20. activity_logs

### Database Rules

- Use primary keys and foreign keys.
- Apply unique constraints where appropriate.
- Use indexes for frequently searched fields.
- Use NUMERIC for monetary values.
- Use proper timestamps.
- Use database transactions for sales and purchases.
- Use parameterized SQL queries.
- Maintain referential integrity.
- Use soft deletion where business history must be preserved.

## 6. Business Logic Requirements

### Sales Workflow

1. Select customer.
2. Add products.
3. Validate available stock.
4. Calculate item totals.
5. Calculate discount and tax.
6. Create sale record.
7. Create sale item records.
8. Reduce inventory.
9. Record payment.
10. Generate invoice.

All database operations related to a sale must use a PostgreSQL transaction.

### Purchase Workflow

1. Select supplier.
2. Add products.
3. Enter quantities and purchase prices.
4. Calculate total.
5. Create purchase.
6. Record purchase items.
7. Confirm stock received.
8. Increase inventory.
9. Record payment.

### Inventory Workflow

- Every stock movement must create an inventory transaction.
- Stock cannot become negative.
- Inventory history must be traceable.
- Stock changes must be consistent with sales and purchases.

## 7. Non-Functional Requirements

- Responsive design.
- Secure API endpoints.
- Password hashing.
- Input validation.
- SQL injection prevention.
- Centralized error handling.
- Pagination for large datasets.
- Reusable React components.
- Optimized SQL queries.
- Loading and empty states.
- Confirmation dialogs for destructive actions.

## 8. Technical Architecture

### Frontend
- React.js
- Vite
- React Router
- Tailwind CSS
- Redux Toolkit
- Axios
- Recharts
- Lucide React

### Backend
- Node.js
- Express.js
- PostgreSQL
- pg
- JWT
- bcryptjs
- express-validator

### Architecture

React Frontend → REST API → Express Controllers → Services → PostgreSQL Database

Use a modular architecture with separate routes, controllers, services, middleware and database configuration.

## 9. API Requirements

Authentication:
- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/logout
- GET /api/auth/me

Dashboard:
- GET /api/dashboard/summary
- GET /api/dashboard/sales-analytics
- GET /api/dashboard/recent-activities

Products:
- GET /api/products
- GET /api/products/:id
- POST /api/products
- PUT /api/products/:id
- DELETE /api/products/:id

Customers:
- GET /api/customers
- POST /api/customers
- PUT /api/customers/:id
- DELETE /api/customers/:id

Suppliers:
- GET /api/suppliers
- POST /api/suppliers
- PUT /api/suppliers/:id
- DELETE /api/suppliers/:id

Sales:
- GET /api/sales
- GET /api/sales/:id
- POST /api/sales
- GET /api/sales/:id/invoice

Purchases:
- GET /api/purchases
- POST /api/purchases
- GET /api/purchases/:id

Inventory:
- GET /api/inventory
- GET /api/inventory/transactions
- POST /api/inventory/adjustments

Employees:
- GET /api/employees
- POST /api/employees
- PUT /api/employees/:id

Reports:
- GET /api/reports/sales
- GET /api/reports/inventory
- GET /api/reports/finance

## 10. Testing Requirements

- Authentication testing.
- Role permission testing.
- CRUD testing.
- API validation.
- Database relationship testing.
- Sales transaction testing.
- Purchase transaction testing.
- Inventory calculation testing.
- Responsive UI testing.

## 11. Deployment Requirements

- Frontend: Vercel.
- Backend: Render.
- Database: Hosted PostgreSQL.
- Source code: GitHub.
- Environment variables for secrets.
- README with setup and deployment instructions.

## 12. Project Success Criteria

The project is considered successful when:

- Users can securely log in.
- Role permissions work correctly.
- CRUD operations work.
- Products and inventory are synchronized.
- Sales and purchases update stock correctly.
- Invoices can be generated.
- Dashboard analytics use real database data.
- Reports display accurate information.
- The application is deployed and accessible through a live URL.

**Important:** Build a functional business application, not just a static dashboard UI. Every major module must connect to the backend and PostgreSQL database.