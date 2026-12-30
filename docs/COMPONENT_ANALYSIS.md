# BizFlow ERP — Shared Component Analysis

Derived from inspecting all **41 Stitch HTML files** in `D:\BizFlow\design-reference` and aligning with [PRD.md](file:///D:/BizFlow/docs/PRD.md).

---

## 1. Layout Shells

### 1.1 `AppShell` (Used by 37 Pages: `b1`–`o2`)
Combines the persistent dark navigation rail and sticky white top bar:
- **`Sidebar` (`w-64 shrink-0 bg-sidebar text-on-sidebar`)**
  - Brand block (`h-[72px]`, `border-b border-on-sidebar-muted/15`): `hub` icon in `bg-primary` square + `BizFlow / Enterprise ERP`.
  - Scrollable `<nav>` with 14 module links (`rounded`, `px-3 py-2.5`, active: `bg-primary text-on-primary`, inactive: `text-on-sidebar-muted hover:text-on-sidebar hover:bg-on-sidebar/5`).
  - **Enhancement over Stitch:** Filter links dynamically by user RBAC permissions (`useAuth().hasPermission`) and add a responsive slide-over drawer for `< lg` viewports (present only as a button in `b1`).
- **`Topbar` (`h-[72px] bg-surface-container border-b border-outline px-6 sticky top-0 z-30`)**
  - Left: Mobile sidebar toggle (`lg:hidden`) + `Breadcrumb` (`BizFlow / Module / Subpage` or back-arrow link on detail/form views like `h3`, `h4`, `i3`, `j2`, `k2`, `l2`, `l3`, `m2`, `n2`, `o2`).
  - Right: Global search input (`w-72`, present in `b1`/`c1`), notification bell with low-stock indicator, help icon, and user profile menu (`SJ` avatar pill + `fullName` + `roleDisplay` + dropdown with Profile & Logout).
- **`AuthLayout` (Used by 4 Pages: `a1`–`a4`)**
  - Variant `split` (`a1`, `a2`): `grid-cols-1 lg:grid-cols-12`, 5-col `bg-sidebar` brand/metrics panel + 7-col centered form card.
  - Variant `centered` (`a3`, `a4`): Top logo header + centered `max-w-md` card + copyright footer.

---

## 2. Core UI Primitives (`components/common/`)

| Component | Stitch Pattern & Classes | Props / Behavior | Used Across |
|---|---|---|---|
| `PageHeader` | Flex row (`justify-between gap-4`): `h1.font-headline.text-headline-lg` + subtitle (`text-on-surface-variant`) + action buttons slot | Accepts `title`, `subtitle`, `badge` (optional `StatusBadge`), and `actions` | All 37 app pages |
| `Button` | Tagged via `data-component-type="button"`: **Primary** (`bg-primary text-on-primary hover:bg-primary-hover`), **Secondary** (`bg-surface-container border border-outline text-on-surface hover:bg-surface-container-low`), **Soft** (`bg-primary-soft text-on-primary-soft`), **Danger Outline** (`border-danger/40 text-danger hover:bg-danger-bg`) | Supports `variant`, `size`, `icon`, `loading`, `disabled`, `type` | All 41 pages |
| `StatCard` (KPI Card) | `bg-surface-container border border-outline rounded-md p-4` or `p-5 shadow-sm flex flex-col gap-2` with uppercase `label-sm` label, `headline-md`/`headline-lg tabular-nums` value, optional icon & delta text/pill | `label`, `value`, `subtext`, `icon`, `trendVariant` | `b1`, `c4`, `e1`, `f3`, `g2`, `h1`, `i1`, `i4`, `h4`, `j3`, `k2`, `l1` |
| `StatusBadge` | Pill (`px-2.5 py-0.5 rounded-full font-label text-label-sm`): **Success** (`bg-success-bg text-success-text`), **Warning** (`bg-warning-bg text-warning-text`), **Danger** (`bg-surface-container border border-danger/40 text-danger`), **Info/Primary** (`bg-primary-soft text-on-primary-soft`) | Maps standardized domain statuses (`paid`, `pending`, `partial`, `overdue`, `in_stock`, `low_stock`, `out_of_stock`, `active`, `on_leave`, `invited`, `suspended`, `received`, `ordered`, `cancelled`) | 20+ list & detail pages |
| `DataTable` | `bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden` wrapping `overflow-x-auto > table`: `thead.bg-surface-container-low.border-b.border-outline` (`th.px-4.py-3.font-label.text-label-sm.uppercase`) + `tbody.divide-y.divide-outline` (`tr.hover:bg-surface-container-low`) | Column config, `tabular-nums` & `font-mono` cell helpers, loading skeleton rows, empty state fallback, optional row click | 23 table-based pages |
| `FilterBar` | `bg-surface-container border border-outline rounded-md p-4 shadow-sm flex flex-wrap items-center justify-between gap-4` | Debounced search input + select dropdowns + date range pickers + result count (`Showing X–Y of Z`) | `c1`, `e1`, `h2`, `j1`, `m2`, extendable to all lists |
| `Pagination` | Footer inside table card (`px-4 py-3 border-t border-outline flex items-center justify-between`) | `page`, `totalPages`, `total`, `onPageChange` (modeled on `c1`) | All paginated tables |
| `Modal` | Backdrop `fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-4` + `bg-surface-container border border-outline rounded-lg p-6 shadow-sm` (modeled on `#cat-modal` in `d1`) | `isOpen`, `onClose`, `title`, `size`, `children`, `footer` | `d1` (Category), `k1` (Department), `l2` (Expense), `l3` (Income), `n1` (Invite User), `g1` (Add Supplier), `h4`/`i4` (Record Payment) |
| `ConfirmDialog` | Extends `Modal` with danger icon, message, Cancel + Danger Confirm button | Required by PRD Section 7 for all deletes & order cancellations | `c1`, `c3`, `d1`, `f1`, `g1`, `h4`, `i4`, `k1`, `l2`, `n1` |
| `AlertBanner` | `rounded px-3.5 py-2.5 flex items-center gap-2` (modeled on `#login-error` in `a1`) | `variant` (`error`, `success`, `warning`), `message` | Auth forms + form validation errors |
| `EmptyState` & `LoadingSpinner` | Centered card state for zero records and spinner/skeleton states | Required by PRD Section 7 | All async views |

---

## 3. Reusable Form & Domain Components

1. **Form Controls (`components/forms/`)**
   - `FormField`: Consistent `<label>` wrapper (`flex flex-col gap-1.5`), `font-label text-label-sm/lg text-on-surface`, validation error message below input.
   - `TextInput`, `SelectInput`, `TextareaInput`, `DateInput`, `NumberInput` (with `tabular-nums` / `font-mono` options), `PasswordInput` (with eye toggle from `a1`).
   - `FileDropzone`: Dashed border dropzone (`c2` pattern) for product images & company logo.
2. **Order & Line-Item Builder (`components/orders/LineItemsEditor.jsx`)**
   - Shared structural pattern between `h3._bizflow_create_new_sale` and `i3._bizflow_create_purchase_order`:
     - Left `xl:col-span-2`: Header metadata card (Customer/Supplier, Date, Terms/Warehouse) + Line Items table (`Add Item` button, product selector with live stock/SKU display, editable quantity/price, removable row, calculated line total).
     - Right `aside`: Sticky Summary card (`Subtotal`, `Discount`, `Tax`, `Grand Total`, optional `Initial Payment` + `Payment Method`, `Submit` + `Cancel`).
3. **Charts & Progress Breakdowns (`components/charts/`)**
   - `RevenueExpensesBarChart` (Recharts `<BarChart>` replacing `b1`'s static CSS bars, using `#4F46E5` and `#E2E8F0`).
   - `CategoryShareBreakdown` / `HorizontalBreakdownCard` (used in `b1` Sales by Category, `h1` Payment Breakdown, `m2` Revenue by Category).
4. **Printable Invoice Document (`features/sales/components/InvoiceDocument.jsx`)**
   - Matches `h5._bizflow_invoice_preview` (`max-w-3xl` white sheet with company branding, `INV-YYYY-XXXX` monospace header, Bill To block, itemized table, tax/discount/paid totals) + `@media print` CSS rules so printing produces a clean document without sidebar/topbar chrome.
5. **Permission Matrix Grid (`features/users/components/PermissionMatrix.jsx`)**
   - Matches `n2._bizflow_roles_permissions`: Role selector pills + module-by-action (`View`, `Create`, `Edit`, `Delete`, `Export`) checkbox table.

---

## 4. State Management Architecture (Redux Toolkit)

| Slice | Responsibilities |
|---|---|
| `authSlice` | `user`, `company`, `permissions[]`, `token`, `isAuthenticated`, `loading`; thunks for `login`, `register`, `fetchMe`, `logout` |
| `uiSlice` | `sidebarOpen` (mobile), `toastNotifications[]`, global search query |
| `dashboardSlice` | KPI summary, monthly revenue/expense series, category breakdown, recent orders, low-stock alerts, recent activities |
| `catalogSlice` | Products & Categories lists, pagination meta, filters, selected product details |
| `inventorySlice` | Stock overview metrics, stock levels, movement transactions, low-stock alerts |
| `crmSlice` | Customers & Suppliers lists, selected entity details + balances |
| `salesSlice` | Sales overview metrics, sales list, active sale detail & invoice payload |
| `purchasesSlice` | Purchase overview metrics, PO list, active PO detail |
| `hrSlice` | Employees & Departments lists, selected profiles |
| `financeSlice` | Finance summary, expenses, income, unified ledger transactions |
| `reportsSlice` | Active report type, date range filters, report datasets |
| `settingsSlice` | Company settings, user management list, roles & permissions matrix |
