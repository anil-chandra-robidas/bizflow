# BizFlow ERP — Stitch Design Audit

**Audit Date:** 2026-12-07  
**Source Directory:** `D:\BizFlow\design-reference` (Read-only; preserved untouched)  
**Design System Spec:** [bizflow_enterprise_erp_design_system.md](file:///D:/BizFlow/design-reference/bizflow_enterprise_erp_design_system.md)  
**Product Requirements:** [PRD.md](file:///D:/BizFlow/docs/PRD.md)

---

## 1. Executive Summary

A complete recursive inspection of `D:\BizFlow\design-reference` confirmed **41 exported HTML pages** (`a1` through `o2`) and **1 design system specification** (`bizflow_enterprise_erp_design_system.md`). All 41 HTML files share an identical Tailwind CSS theme configuration, Google Fonts typography (`Inter` + `JetBrains Mono`), and `Material Symbols Outlined` iconography.

The visual language is **Modern Enterprise Minimalism**:
- High-contrast dark navy sidebar (`#111827`) paired with an airy slate canvas (`#F8FAFC`).
- Crisp `#FFFFFF` cards and data tables with `1px` `#E2E8F0` borders and `shadow-sm`.
- Indigo (`#4F46E5`) reserved for primary actions and active navigation states.
- Monospace (`JetBrains Mono`) and `tabular-nums` alignment for SKUs, invoice/PO codes, and monetary values.

---

## 2. Design System Analysis

### 2.1 Color Palette Tokens

| Token | Hex | Usage |
|---|---|---|
| `primary` | `#4F46E5` | Primary buttons, active sidebar item, focus rings, chart bars |
| `on-primary` | `#FFFFFF` | Text/icons on primary fill |
| `primary-hover` | `#4338CA` | Primary button hover state |
| `primary-soft` | `#EEF2FF` | Avatar circles, subtle icon badges, secondary highlights |
| `on-primary-soft` | `#3730A3` | Text/icons inside `primary-soft` containers |
| `sidebar` | `#111827` | App sidebar (`256px`) and Auth split brand panel |
| `on-sidebar` | `#F8FAFC` | Brand title and hovered sidebar items |
| `on-sidebar-muted` | `#94A3B8` | Inactive sidebar links and brand subtitles |
| `surface` | `#F8FAFC` | Page canvas background and form input fill |
| `on-surface` | `#0F172A` | Primary headings, body values, table headers |
| `surface-container` | `#FFFFFF` | Cards, tables, sticky topbar, modals |
| `surface-container-low` | `#F1F5F9` | Table header rows, hover rows, progress bar tracks |
| `on-surface-variant` | `#64748B` | Subtitles, placeholders, secondary metadata |
| `outline` | `#E2E8F0` | Card/table/input 1px borders and dividers |
| `success` / `success-text` / `success-bg` | `#12853D` / `#15803D` / `#DCFCE7` | Paid, Active, In Stock, Approved badges & positive deltas |
| `warning` / `warning-text` / `warning-bg` | `#A06707` / `#B45309` / `#FEF3C7` | Pending, Low Stock, On Leave, Balance Due badges |
| `danger` / `danger-bg` | `#DC2626` / `#FEE2E2` | Out of Stock, Overdue, Suspended, destructive actions, error alerts |

### 2.2 Typography Scale

- **Primary Font:** `Inter` (`400`, `500`, `600`, `700`) via Google Fonts.
- **Monospace Font:** `JetBrains Mono` (`500`) for SKUs (`SKU-CHR-101`), Invoices (`INV-2026-1048`), POs (`PO-2026-0412`), Employee IDs (`EMP-0104`), Ledger entries (`GL-2026-814`), and Tax IDs.
- **Token Scale:**
  - `display-lg`: `36px / 44px` (`700`, `-0.75px`)
  - `headline-lg`: `28px / 36px` (`700`, `-0.5px`) — Main page titles (`h1`)
  - `headline-md`: `22px / 30px` (`700`, `-0.25px`) — Auth headings, KPI values, invoice header
  - `title-lg`: `18px / 26px` (`600`, `-0.1px`) — Card/section headings (`h2`)
  - `title-md`: `15px / 22px` (`600`, `0px`) — Table primary labels, department titles
  - `body-lg`: `15px / 24px` (`400`)
  - `body-md`: `14px / 20px` (`400`) — Standard table cells, descriptions, inputs
  - `label-lg`: `14px / 20px` (`500`) — Nav items, buttons, breadcrumbs, form labels
  - `label-sm`: `12px / 16px` (`600`, `0.2px`) — Table column headers (`uppercase`), badges, KPI captions
  - `mono-sm`: `12px / 16px` (`500`) — IDs, SKUs, codes

### 2.3 Spacing, Radii & Motion

- **Layout Dimensions:** Sidebar `w-64` (`256px`), Top Header `h-[72px]` (`72px`), Main Workspace `p-6` (`24px`) with `gap-6` (`24px`) vertical rhythm.
- **Radii:** `sm` (`4px`), `DEFAULT` (`8px` on buttons/inputs/nav links), `md` (`12px` on cards/tables), `lg` (`16px` on auth/modal cards), `full` (`9999px` on status pills & avatars).
- **Motion:** `state-change` (`120ms ease-out`), `surface-enter` (`200ms cubic-bezier(0.2, 0, 0, 1)`).
- **Tailwind Plugins:** `@tailwindcss/forms` and `@tailwindcss/container-queries` are enabled in every HTML export.

---

## 3. Assets, Fonts, Icons & Media Inspection

| Asset Category | Current State in `design-reference/` | Notes for Vite + React Implementation |
|---|---|---|
| **Local Images / SVGs** | **0 local image files**, **0 `<img>` tags**, **0 `<svg>` tags** | All UI visuals rely purely on CSS + Google Material Symbols. |
| **External Scripts/CSS** | `cdn.tailwindcss.com?plugins=forms,container-queries` | Replace with compiled Tailwind CSS (`tailwindcss` + `@tailwindcss/forms` in Vite build). |
| **Fonts** | Google Fonts CDN: `Inter` (400, 500, 600, 700) & `JetBrains Mono` (500) | Bundle via `@fontsource/inter` and `@fontsource/jetbrains-mono` (or Google Fonts link in `index.html`) for reliable rendering. |
| **Icons** | `Material Symbols Outlined` (`48` unique glyphs used across 41 pages) | All 48 glyphs identified (see Section 3.1). Can render via `material-symbols` font package for 100% Stitch fidelity or map to `lucide-react` (PRD Section 8). |
| **Charts** | Static CSS flex/grid bars in `b1` (6-month bar chart + category progress bars), `h1` (payment breakdown), `m2` (revenue by category) | Upgrade dashboard & report charts to interactive **Recharts** components styled with Stitch tokens (`#4F46E5`, `#E2E8F0`, `#12853D`, `#A06707`), while keeping clean progress bars where appropriate. |
| **Upload Placeholders** | Product image dropzone in `c2` (`cloud_upload`); PRD also specifies Company Logo in Settings (`o1`) | Implement real image upload/preview handling (or URL/base64/local static upload endpoint) in Backend + React. |

### 3.1 Complete Inventory of 48 Material Symbols Icons Used

`account_balance`, `add`, `apartment`, `arrow_back`, `badge`, `bar_chart`, `category`, `chair`, `check`, `check_circle`, `close`, `cloud_upload`, `credit_card`, `dashboard`, `description`, `desktop_windows`, `download`, `edit`, `error`, `groups`, `help`, `hub`, `inventory`, `inventory_2`, `key`, `list_alt`, `local_shipping`, `lock_reset`, `manage_accounts`, `menu`, `menu_book`, `notifications`, `payments`, `person_add`, `point_of_sale`, `qr_code_scanner`, `receipt`, `receipt_long`, `save`, `search`, `send`, `settings`, `shield_person`, `shopping_cart`, `swap_vert`, `trending_up`, `visibility`, `warehouse`.

---

## 4. Complete List of All 41 Stitch HTML Pages

| # | Folder | Title | Category | Layout Pattern |
|---|---|---|---|---|
| 1 | `a1._bizflow_login` | A1. BizFlow — Login | Auth | Split 5/7 Brand + Card |
| 2 | `a2._bizflow_register` | A2. BizFlow — Register | Auth | Split 5/7 Brand + Card |
| 3 | `a3._bizflow_forgot_password` | A3. BizFlow — Forgot Password | Auth | Centered Card + Header/Footer |
| 4 | `a4._bizflow_reset_password` | A4. BizFlow — Reset Password | Auth | Centered Card + Header/Footer |
| 5 | `b1._bizflow_analytics_dashboard` | B1. BizFlow — Analytics Dashboard | Dashboard | AppShell (KPIs + Charts + Tables + Alerts) |
| 6 | `c1._bizflow_product_list` | C1. BizFlow — Product List | Products | AppShell (Filters + Table + Pagination) |
| 7 | `c2._bizflow_add_product` | C2. BizFlow — Add Product | Products | AppShell (8/4 Form + Media Dropzone) |
| 8 | `c3._bizflow_edit_product` | C3. BizFlow — Edit Product | Products | AppShell (Single Form + Delete/Save Footer) |
| 9 | `c4._bizflow_product_details` | C4. BizFlow — Product Details | Products | AppShell (Entity Header + 4 KPIs + Table) |
| 10 | `d1._bizflow_category_management` | D1. BizFlow — Category Management | Categories | AppShell (Table + Inline Modal) |
| 11 | `e1._bizflow_inventory_overview` | E1. BizFlow — Inventory Overview | Inventory | AppShell (4 KPIs + Filterable Log Table) |
| 12 | `e2._bizflow_stock_adjustment` | E2. BizFlow — Stock Adjustment | Inventory | AppShell (2-Col Form Card) |
| 13 | `e3._bizflow_low_stock_alerts` | E3. BizFlow — Low Stock Alerts | Inventory | AppShell (Alert Table + Restock CTA) |
| 14 | `f1._bizflow_customer_list` | F1. BizFlow — Customer List | Customers | AppShell (Data Table) |
| 15 | `f2._bizflow_add_customer` | F2. BizFlow — Add Customer | Customers | AppShell (2-Col Form Card) |
| 16 | `f3._bizflow_customer_details` | F3. BizFlow — Customer Details | Customers | AppShell (Header + 3 KPIs + Invoice Table) |
| 17 | `g1._bizflow_supplier_list` | G1. BizFlow — Supplier List | Suppliers | AppShell (Data Table) |
| 18 | `g2._bizflow_supplier_details` | G2. BizFlow — Supplier Details | Suppliers | AppShell (Header + 3 KPIs + PO Table) |
| 19 | `h1._bizflow_sales_overview` | H1. BizFlow — Sales Overview | Sales | AppShell (4 KPIs + 2/1 Table & Breakdown) |
| 20 | `h2._bizflow_sales_list` | H2. BizFlow — Sales List | Sales | AppShell (Filter Bar + Sales Table) |
| 21 | `h3._bizflow_create_new_sale` | H3. BizFlow — Create New Sale | Sales | AppShell (2/1 Form + Line Items + Summary) |
| 22 | `h4._bizflow_sale_details` | H4. BizFlow — Sale Details | Sales | AppShell (Header + 3 Info Cards + Items Table) |
| 23 | `h5._bizflow_invoice_preview` | H5. BizFlow — Invoice Preview | Sales | AppShell (Printable Invoice Document Card) |
| 24 | `i1._bizflow_purchase_overview` | I1. BizFlow — Purchase Overview | Purchases | AppShell (4 KPIs + Recent POs Table) |
| 25 | `i2._bizflow_purchase_orders` | I2. BizFlow — Purchase Orders | Purchases | AppShell (PO Data Table) |
| 26 | `i3._bizflow_create_purchase_order` | I3. BizFlow — Create Purchase Order | Purchases | AppShell (2/1 Form + Line Items + Summary) |
| 27 | `i4._bizflow_purchase_order_details` | I4. BizFlow — Purchase Order Details | Purchases | AppShell (Header + 3 Info Cards + Items Table) |
| 28 | `j1._bizflow_employee_directory` | J1. BizFlow — Employee Directory | HR | AppShell (Search/Dept Filter + Table) |
| 29 | `j2._bizflow_add_employee` | J2. BizFlow — Add Employee | HR | AppShell (2-Section Form Card) |
| 30 | `j3._bizflow_employee_profile` | J3. BizFlow — Employee Profile | HR | AppShell (Profile Hero + 3 KPIs + Info Grid) |
| 31 | `k1._bizflow_departments` | K1. BizFlow — Departments | HR | AppShell (2-Col Department Card Grid) |
| 32 | `k2._bizflow_department_details` | K2. BizFlow — Department Details | HR | AppShell (Header + 3 KPIs + Roster Table) |
| 33 | `l1._bizflow_finance_overview` | L1. BizFlow — Finance Overview | Finance | AppShell (4 KPIs + Transactions Table) |
| 34 | `l2._bizflow_expense_tracking` | L2. BizFlow — Expense Tracking | Finance | AppShell (Expense Table) |
| 35 | `l3._bizflow_general_ledger` | L3. BizFlow — General Ledger | Finance | AppShell (Ledger Table + CSV Export) |
| 36 | `m1._bizflow_reports_analytics` | M1. BizFlow — Reports & Analytics | Reports | AppShell (2-Col Report Hub Card Grid) |
| 37 | `m2._bizflow_sales_performance_report` | M2. BizFlow — Sales Performance Report | Reports | AppShell (Category Breakdown + Top SKUs Table) |
| 38 | `n1._bizflow_user_management` | N1. BizFlow — User Management | Admin | AppShell (User Seat & 2FA Table) |
| 39 | `n2._bizflow_roles_permissions` | N2. BizFlow — Roles & Permissions | Admin | AppShell (Role Tabs + Permission Checkbox Matrix) |
| 40 | `o1._bizflow_general_settings` | O1. BizFlow — General Settings | Settings | AppShell (2-Section Settings Form) |
| 41 | `o2._bizflow_billing_subscription` | O2. BizFlow — Billing & Subscription | Settings | AppShell (Plan/Card Summary + Billing History) |

---

## 5. Inconsistencies, Gaps & Recommendations

### 5.1 Design & Structural Inconsistencies in Stitch Exports
1. **Header Feature Drift:** `b1` includes the mobile hamburger menu button, global search bar, notification bell with badge, and help button; `c1` includes global search + icons; `c2`–`o2` omit the mobile menu button, global search, and notification/help buttons. **Fix:** Standardize a single React `AppShell` (`Sidebar` + responsive mobile drawer + unified `Topbar`) across all 37 authenticated routes.
2. **Fixed Export Height:** All 41 files have `min-h-[1024px]` (`data-stitch-vh="min-h-[1024px]===min-h-screen"`). **Fix:** Use `min-h-screen` in React.
3. **Static / Placeholder Links & Submit Controls:**
   - `a1` uses `#forgot` and `#register`; `a2`/`a3` point to `../bizflow-login/Login.html`.
   - `g1` ("Add Supplier") links to `SupplierDetails.html` because no `AddSupplier` HTML page was exported.
   - `h3`, `i3`, and `j2` render primary submit buttons as `<a>` tags instead of `<button type="submit">`.
   - `e3` ("Create PO" on low-stock items) links to `StockAdjustment.html` instead of `/purchases/new`.
4. **Pagination & Empty/Loading States:** Only `c1` includes pagination controls; none include loading skeletons, empty states, or confirmation dialogs. **Fix:** Build reusable `Pagination`, `LoadingSpinner`/`Skeleton`, `EmptyState`, and `ConfirmDialog` components per PRD Section 7.

### 5.2 PRD Functional Coverage Gaps (Screens to Extend Using Stitch Patterns)
Comparing the 41 Stitch screens against [PRD.md](file:///D:/BizFlow/docs/PRD.md) Section 4:
- **Suppliers Add/Edit:** Add a modal or `/suppliers/new` + `/suppliers/:id/edit` form using the `f2._bizflow_add_customer` layout.
- **Customer & Employee Edit:** Extend `f2` and `j2` to support both Create and Edit modes (just as `c2` and `c3` do for Products).
- **Department Create/Edit Modal:** Add modal triggered by `Add Department` in `k1` (matching `d1`'s modal pattern).
- **Finance Income & Expense Creation:** `l1`–`l3` cover overview, expenses, and ledger, while PRD Section 4.K also requires **Income management**, **Record Expense** modal/form, **Expense categories**, and **Profit & Loss summary**.
- **Reports Breadth:** `m1` links to `m2` (Sales Performance), Inventory, Finance, and Purchases. Add dedicated report views/tabs (with date-range filters and real CSV downloads) for Inventory, Finance/P&L, Purchases, and Customers using `m2`'s layout.
- **Settings Completeness:** `o1` covers Company Info and Currency; also include Company Logo upload, Default Tax Rate, Notification Preferences, and User Profile Settings per PRD Section 4.M, plus `Invite User` modal on `n1`.
- **Invoice Printing:** `h5` provides the clean invoice layout; add a `Print / Download PDF` (`window.print()` with `@media print` hiding sidebar/topbar) button alongside `Send to Customer`.
