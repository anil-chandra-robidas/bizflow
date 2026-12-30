import { Router } from 'express';
import {
  exportCustomersReport,
  exportFinanceReport,
  exportInventoryReport,
  exportPurchasesReport,
  exportSalesReport,
  fetchCustomersReport,
  fetchFinanceReport,
  fetchInventoryReport,
  fetchPurchasesReport,
  fetchReportFilters,
  fetchReportsOverview,
  fetchSalesReport,
} from '../controllers/reports.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { reportQueryValidator } from '../validators/reports.validator.js';

const router = Router();

router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get('/overview', requirePermission('reports:read'), reportQueryValidator, validateRequest, fetchReportsOverview);
router.get('/filters', requirePermission('reports:read'), fetchReportFilters);
router.get('/sales/export', requirePermission('reports:export'), reportQueryValidator, validateRequest, exportSalesReport);
router.get('/sales', requirePermission('reports:read'), reportQueryValidator, validateRequest, fetchSalesReport);
router.get('/purchases/export', requirePermission('reports:export'), reportQueryValidator, validateRequest, exportPurchasesReport);
router.get('/purchases', requirePermission('reports:read'), reportQueryValidator, validateRequest, fetchPurchasesReport);
router.get('/inventory/export', requirePermission('reports:export'), reportQueryValidator, validateRequest, exportInventoryReport);
router.get('/inventory', requirePermission('reports:read'), reportQueryValidator, validateRequest, fetchInventoryReport);
router.get('/customers/export', requirePermission('reports:export'), reportQueryValidator, validateRequest, exportCustomersReport);
router.get('/customers', requirePermission('reports:read'), reportQueryValidator, validateRequest, fetchCustomersReport);
router.get('/finance/export', requirePermission('reports:export'), reportQueryValidator, validateRequest, exportFinanceReport);
router.get('/finance', requirePermission('reports:read'), reportQueryValidator, validateRequest, fetchFinanceReport);

export default router;
