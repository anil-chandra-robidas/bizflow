import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/store/authSlice.js';
import categoriesReducer from '../features/categories/store/categoriesSlice.js';
import customersReducer from '../features/customers/store/customersSlice.js';
import dashboardReducer from '../features/dashboard/store/dashboardSlice.js';
import inventoryReducer from '../features/inventory/store/inventorySlice.js';
import productsReducer from '../features/products/store/productsSlice.js';
import salesReducer from '../features/sales/store/salesSlice.js';
import suppliersReducer from '../features/suppliers/store/suppliersSlice.js';
import purchasesReducer from '../features/purchases/store/purchasesSlice.js';
import departmentsReducer from '../features/departments/store/departmentsSlice.js';
import employeesReducer from '../features/employees/store/employeesSlice.js';
import financeReducer from '../features/finance/store/financeSlice.js';
import reportsReducer from '../features/reports/store/reportsSlice.js';
import appReducer from './appSlice.js';

export const store = configureStore({
  reducer: {
    app: appReducer,
    auth: authReducer,
    dashboard: dashboardReducer,
    categories: categoriesReducer,
    customers: customersReducer,
    products: productsReducer,
    inventory: inventoryReducer,
    sales: salesReducer,
    suppliers: suppliersReducer,
    purchases: purchasesReducer,
    departments: departmentsReducer,
    employees: employeesReducer,
    finance: financeReducer,
    reports: reportsReducer,
  },
});
