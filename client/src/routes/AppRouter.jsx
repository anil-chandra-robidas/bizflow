import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import AppShell from '../components/layout/AppShell.jsx';
import ProtectedRoute from '../features/auth/components/ProtectedRoute.jsx';
import PublicOnlyRoute from '../features/auth/components/PublicOnlyRoute.jsx';

const CompanySelectionPage = lazy(() =>
  import('../features/auth/pages/CompanySelectionPage.jsx'),
);
const ForgotPasswordPage = lazy(() =>
  import('../features/auth/pages/ForgotPasswordPage.jsx'),
);
const LoginPage = lazy(() => import('../features/auth/pages/LoginPage.jsx'));
const ResetPasswordPage = lazy(() =>
  import('../features/auth/pages/ResetPasswordPage.jsx'),
);
const DashboardPage = lazy(() =>
  import('../features/dashboard/pages/DashboardPage.jsx'),
);
const CategoryManagementPage = lazy(() =>
  import('../features/categories/pages/CategoryManagementPage.jsx'),
);
const ProductListPage = lazy(() =>
  import('../features/products/pages/ProductListPage.jsx'),
);
const ProductFormPage = lazy(() =>
  import('../features/products/pages/ProductFormPage.jsx'),
);
const ProductDetailsPage = lazy(() =>
  import('../features/products/pages/ProductDetailsPage.jsx'),
);
const InventoryOverviewPage = lazy(() =>
  import('../features/inventory/pages/InventoryOverviewPage.jsx'),
);
const StockAdjustmentPage = lazy(() =>
  import('../features/inventory/pages/StockAdjustmentPage.jsx'),
);
const LowStockAlertsPage = lazy(() =>
  import('../features/inventory/pages/LowStockAlertsPage.jsx'),
);
const CustomerListPage = lazy(() =>
  import('../features/customers/pages/CustomerListPage.jsx'),
);
const CustomerFormPage = lazy(() =>
  import('../features/customers/pages/CustomerFormPage.jsx'),
);
const CustomerDetailsPage = lazy(() =>
  import('../features/customers/pages/CustomerDetailsPage.jsx'),
);
const SalesOverviewPage = lazy(() =>
  import('../features/sales/pages/SalesOverviewPage.jsx'),
);
const SalesListPage = lazy(() =>
  import('../features/sales/pages/SalesListPage.jsx'),
);
const CreateSalePage = lazy(() =>
  import('../features/sales/pages/CreateSalePage.jsx'),
);
const SaleDetailsPage = lazy(() =>
  import('../features/sales/pages/SaleDetailsPage.jsx'),
);
const InvoicePreviewPage = lazy(() =>
  import('../features/sales/pages/InvoicePreviewPage.jsx'),
);
const DepartmentsPage = lazy(() =>
  import('../features/departments/pages/DepartmentsPage.jsx'),
);
const DepartmentDetailsPage = lazy(() =>
  import('../features/departments/pages/DepartmentDetailsPage.jsx'),
);
const EmployeeDirectoryPage = lazy(() =>
  import('../features/employees/pages/EmployeeDirectoryPage.jsx'),
);
const EmployeeFormPage = lazy(() =>
  import('../features/employees/pages/EmployeeFormPage.jsx'),
);
const EmployeeProfilePage = lazy(() =>
  import('../features/employees/pages/EmployeeProfilePage.jsx'),
);
const ReportsOverviewPage = lazy(() =>
  import('../features/reports/pages/ReportsOverviewPage.jsx'),
);
const SalesReportPage = lazy(() =>
  import('../features/reports/pages/SalesReportPage.jsx'),
);
const PurchaseReportPage = lazy(() =>
  import('../features/reports/pages/PurchaseReportPage.jsx'),
);
const InventoryReportPage = lazy(() =>
  import('../features/reports/pages/InventoryReportPage.jsx'),
);
const CustomerReportPage = lazy(() =>
  import('../features/reports/pages/CustomerReportPage.jsx'),
);
const FinanceReportPage = lazy(() =>
  import('../features/reports/pages/FinanceReportPage.jsx'),
);
const SupplierListPage = lazy(() => import('../features/suppliers/pages/SupplierListPage.jsx'));
const SupplierFormPage = lazy(() => import('../features/suppliers/pages/SupplierFormPage.jsx'));
const SupplierDetailsPage = lazy(() => import('../features/suppliers/pages/SupplierDetailsPage.jsx'));
const PurchaseOverviewPage = lazy(() => import('../features/purchases/pages/PurchaseOverviewPage.jsx'));
const PurchaseOrdersPage = lazy(() => import('../features/purchases/pages/PurchaseOrdersPage.jsx'));
const CreatePurchasePage = lazy(() => import('../features/purchases/pages/CreatePurchasePage.jsx'));
const PurchaseDetailsPage = lazy(() => import('../features/purchases/pages/PurchaseDetailsPage.jsx'));
const FinanceOverviewPage = lazy(() => import('../features/finance/pages/FinanceOverviewPage.jsx'));
const IncomeListPage = lazy(() => import('../features/finance/pages/IncomeListPage.jsx'));
const IncomeFormPage = lazy(() => import('../features/finance/pages/IncomeFormPage.jsx'));
const IncomeDetailPage = lazy(() => import('../features/finance/pages/IncomeDetailPage.jsx'));
const ExpenseListPage = lazy(() => import('../features/finance/pages/ExpenseListPage.jsx'));
const ExpenseFormPage = lazy(() => import('../features/finance/pages/ExpenseFormPage.jsx'));
const ExpenseDetailPage = lazy(() => import('../features/finance/pages/ExpenseDetailPage.jsx'));
const ModulePlaceholderPage = lazy(() => import('../pages/ModulePlaceholderPage.jsx'));
const UserListPage = lazy(() => import('../features/users/pages/UserListPage.jsx'));
const UserInvitePage = lazy(() => import('../features/users/pages/UserInvitePage.jsx'));
const UserDetailsPage = lazy(() => import('../features/users/pages/UserDetailsPage.jsx'));
const UserEditPage = lazy(() => import('../features/users/pages/UserEditPage.jsx'));
const RoleListPage = lazy(() => import('../features/roles/pages/RoleListPage.jsx'));
const RoleEditPage = lazy(() => import('../features/roles/pages/RoleEditPage.jsx'));
const RoleDetailsPage = lazy(() => import('../features/roles/pages/RoleDetailsPage.jsx'));
const SettingsPage = lazy(() => import('../features/settings/pages/SettingsPage.jsx'));

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingSpinner label="Loading workspace..." />}>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute redirectIfSelecting>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route path="/select-company" element={<CompanySelectionPage />} />
          <Route
            path="/forgot-password"
            element={
              <PublicOnlyRoute>
                <ForgotPasswordPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/reset-password"
            element={
              <PublicOnlyRoute>
                <ResetPasswordPage />
              </PublicOnlyRoute>
            }
          />

          {/* Authenticated Application Shell Routes */}
          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />

            {/* Phase 5: Products, Categories & Inventory */}
            <Route
              path="/products"
              element={
                <ProtectedRoute requiredPermission="products:read" inline>
                  <ProductListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/products/new"
              element={
                <ProtectedRoute requiredPermission="products:create" inline>
                  <ProductFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/products/:id"
              element={
                <ProtectedRoute requiredPermission="products:read" inline>
                  <ProductDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/products/:id/edit"
              element={
                <ProtectedRoute requiredPermission="products:update" inline>
                  <ProductFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/categories"
              element={
                <ProtectedRoute requiredPermission="categories:read" inline>
                  <CategoryManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inventory"
              element={
                <ProtectedRoute requiredPermission="inventory:read" inline>
                  <InventoryOverviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inventory/adjust"
              element={
                <ProtectedRoute requiredPermission="inventory:adjust" inline>
                  <StockAdjustmentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inventory/low-stock"
              element={
                <ProtectedRoute requiredPermission="inventory:read" inline>
                  <LowStockAlertsPage />
                </ProtectedRoute>
              }
            />

            {/* Phase 6: Customer Management */}
            <Route
              path="/customers"
              element={
                <ProtectedRoute requiredPermission="customers:read" inline>
                  <CustomerListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/customers/new"
              element={
                <ProtectedRoute requiredPermission="customers:create" inline>
                  <CustomerFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/customers/:id"
              element={
                <ProtectedRoute requiredPermission="customers:read" inline>
                  <CustomerDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/customers/:id/edit"
              element={
                <ProtectedRoute requiredPermission="customers:update" inline>
                  <CustomerFormPage />
                </ProtectedRoute>
              }
            />
            {/* Phase 7: Sales Management & POS */}
            <Route
              path="/sales"
              element={
                <ProtectedRoute requiredPermission="sales:read" inline>
                  <SalesOverviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sales/list"
              element={
                <ProtectedRoute requiredPermission="sales:read" inline>
                  <SalesListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sales/new"
              element={
                <ProtectedRoute requiredPermission="sales:create" inline>
                  <CreateSalePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sales/:id"
              element={
                <ProtectedRoute requiredPermission="sales:read" inline>
                  <SaleDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sales/:id/invoice"
              element={
                <ProtectedRoute requiredPermission="sales:read" inline>
                  <InvoicePreviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/suppliers"
              element={<ProtectedRoute requiredPermission="suppliers:read" inline><SupplierListPage /></ProtectedRoute>}
            />
            <Route
              path="/suppliers/new"
              element={<ProtectedRoute requiredPermission="suppliers:create" inline><SupplierFormPage /></ProtectedRoute>}
            />
            <Route
              path="/suppliers/:id/edit"
              element={<ProtectedRoute requiredPermission="suppliers:update" inline><SupplierFormPage /></ProtectedRoute>}
            />
            <Route
              path="/suppliers/:id"
              element={<ProtectedRoute requiredPermission="suppliers:read" inline><SupplierDetailsPage /></ProtectedRoute>}
            />
            <Route
              path="/purchases"
              element={<ProtectedRoute requiredPermission="purchases:read" inline><PurchaseOverviewPage /></ProtectedRoute>}
            />
            <Route
              path="/purchases/list"
              element={<ProtectedRoute requiredPermission="purchases:read" inline><PurchaseOrdersPage /></ProtectedRoute>}
            />
            <Route
              path="/purchases/new"
              element={<ProtectedRoute requiredPermission="purchases:create" inline><CreatePurchasePage /></ProtectedRoute>}
            />
            <Route
              path="/purchases/:id"
              element={<ProtectedRoute requiredPermission="purchases:read" inline><PurchaseDetailsPage /></ProtectedRoute>}
            />
            <Route
              path="/employees"
              element={<ProtectedRoute requiredPermission="employees:read" inline><EmployeeDirectoryPage /></ProtectedRoute>}
            />
            <Route
              path="/employees/new"
              element={<ProtectedRoute requiredPermission="employees:create" inline><EmployeeFormPage /></ProtectedRoute>}
            />
            <Route
              path="/employees/:id/edit"
              element={<ProtectedRoute requiredPermission="employees:update" inline><EmployeeFormPage /></ProtectedRoute>}
            />
            <Route
              path="/employees/:id"
              element={<ProtectedRoute requiredPermission="employees:read" inline><EmployeeProfilePage /></ProtectedRoute>}
            />
            <Route
              path="/departments"
              element={<ProtectedRoute requiredPermission="departments:read" inline><DepartmentsPage /></ProtectedRoute>}
            />
            <Route
              path="/departments/:id"
              element={<ProtectedRoute requiredPermission="departments:read" inline><DepartmentDetailsPage /></ProtectedRoute>}
            />
            <Route
              path="/finance"
              element={<ProtectedRoute requiredPermission="finance:read" inline><FinanceOverviewPage /></ProtectedRoute>}
            />
            <Route
              path="/finance/income"
              element={<ProtectedRoute requiredPermission="finance:read" inline><IncomeListPage /></ProtectedRoute>}
            />
            <Route
              path="/finance/income/new"
              element={<ProtectedRoute requiredPermission="finance:create" inline><IncomeFormPage /></ProtectedRoute>}
            />
            <Route
              path="/finance/income/:id"
              element={<ProtectedRoute requiredPermission="finance:read" inline><IncomeDetailPage /></ProtectedRoute>}
            />
            <Route
              path="/finance/expenses"
              element={<ProtectedRoute requiredPermission="finance:read" inline><ExpenseListPage /></ProtectedRoute>}
            />
            <Route
              path="/finance/expenses/new"
              element={<ProtectedRoute requiredPermission="finance:create" inline><ExpenseFormPage /></ProtectedRoute>}
            />
            <Route
              path="/finance/expenses/:id"
              element={<ProtectedRoute requiredPermission="finance:read" inline><ExpenseDetailPage /></ProtectedRoute>}
            />
            <Route path="/reports" element={<ProtectedRoute requiredPermission="reports:read" inline><ReportsOverviewPage /></ProtectedRoute>} />
            <Route path="/reports/sales" element={<ProtectedRoute requiredPermission="reports:read" inline><SalesReportPage /></ProtectedRoute>} />
            <Route path="/reports/purchases" element={<ProtectedRoute requiredPermission="reports:read" inline><PurchaseReportPage /></ProtectedRoute>} />
            <Route path="/reports/inventory" element={<ProtectedRoute requiredPermission="reports:read" inline><InventoryReportPage /></ProtectedRoute>} />
            <Route path="/reports/customers" element={<ProtectedRoute requiredPermission="reports:read" inline><CustomerReportPage /></ProtectedRoute>} />
            <Route path="/reports/finance" element={<ProtectedRoute requiredPermission="reports:read" inline><FinanceReportPage /></ProtectedRoute>} />
            <Route path="/users" element={<ProtectedRoute requiredPermission="users:manage" inline><UserListPage /></ProtectedRoute>} />
            <Route path="/users/invite" element={<ProtectedRoute requiredPermission="users:manage" inline><UserInvitePage /></ProtectedRoute>} />
            <Route path="/users/:id/edit" element={<ProtectedRoute requiredPermission="users:manage" inline><UserEditPage /></ProtectedRoute>} />
            <Route path="/users/:id" element={<ProtectedRoute requiredPermission="users:manage" inline><UserDetailsPage /></ProtectedRoute>} />
            <Route path="/roles" element={<ProtectedRoute requiredPermission="roles:manage" inline><RoleListPage /></ProtectedRoute>} />
            <Route path="/roles/new" element={<ProtectedRoute requiredPermission="roles:manage" inline><RoleEditPage /></ProtectedRoute>} />
            <Route path="/roles/:id/edit" element={<ProtectedRoute requiredPermission="roles:manage" inline><RoleEditPage /></ProtectedRoute>} />
            <Route path="/roles/:id" element={<ProtectedRoute requiredPermission="roles:manage" inline><RoleDetailsPage /></ProtectedRoute>} />
            <Route
              path="/settings/*"
              element={
                <ProtectedRoute requiredPermission="settings:manage" inline>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
