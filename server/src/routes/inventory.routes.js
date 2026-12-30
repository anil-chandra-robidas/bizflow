import { Router } from 'express';
import {
  createStockAdjustmentHandler,
  fetchInventoryOverview,
  fetchInventoryReconciliation,
  fetchInventoryTransactions,
} from '../controllers/inventory.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  inventoryOverviewValidator,
  inventoryTransactionsValidator,
  stockAdjustmentValidator,
} from '../validators/inventory.validator.js';

const router = Router();

router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get(
  '/',
  requirePermission('inventory:read'),
  inventoryOverviewValidator,
  validateRequest,
  fetchInventoryOverview,
);

router.get(
  '/transactions',
  requirePermission('inventory:read'),
  inventoryTransactionsValidator,
  validateRequest,
  fetchInventoryTransactions,
);

router.get(
  '/reconciliation',
  requirePermission('inventory:read'),
  fetchInventoryReconciliation,
);

router.post(
  '/adjustments',
  requirePermission('inventory:adjust'),
  stockAdjustmentValidator,
  validateRequest,
  createStockAdjustmentHandler,
);

export default router;
