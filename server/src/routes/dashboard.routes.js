import { Router } from 'express';
import {
  fetchDashboardSummary,
  fetchNotifications,
  fetchRecentActivities,
  fetchSalesAnalytics,
  searchWorkspace,
} from '../controllers/dashboard.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requireAnyPermission, requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  dashboardRangeValidator,
  dashboardSearchValidator,
  recentActivitiesValidator,
} from '../validators/dashboard.validator.js';

const router = Router();

router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get(
  '/summary',
  requirePermission('dashboard:read'),
  dashboardRangeValidator,
  validateRequest,
  fetchDashboardSummary,
);

router.get(
  '/sales-analytics',
  requirePermission('dashboard:read'),
  dashboardRangeValidator,
  validateRequest,
  fetchSalesAnalytics,
);

router.get(
  '/recent-activities',
  requirePermission('dashboard:read'),
  recentActivitiesValidator,
  validateRequest,
  fetchRecentActivities,
);

router.get(
  '/notifications',
  requireAnyPermission('dashboard:read', 'inventory:read', 'sales:read'),
  fetchNotifications,
);

router.get(
  '/search',
  requireAnyPermission('dashboard:read', 'products:read', 'customers:read', 'sales:read'),
  dashboardSearchValidator,
  validateRequest,
  searchWorkspace,
);

export default router;
