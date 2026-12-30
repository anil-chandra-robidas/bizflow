import { Router } from 'express';
import {
  createSaleHandler,
  fetchSaleById,
  fetchSales,
  fetchSalesOverview,
  recordSalePaymentHandler,
  updateSaleStatusHandler,
} from '../controllers/sale.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  createSaleValidator,
  listSalesValidator,
  recordSalePaymentValidator,
  saleIdParamValidator,
  updateSaleStatusValidator,
} from '../validators/sale.validator.js';

const router = Router();

router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get('/overview', requirePermission('sales:read'), fetchSalesOverview);
router.get('/', requirePermission('sales:read'), listSalesValidator, validateRequest, fetchSales);
router.post('/', requirePermission('sales:create'), createSaleValidator, validateRequest, createSaleHandler);
router.get('/:id/invoice', requirePermission('sales:read'), saleIdParamValidator, validateRequest, fetchSaleById);
router.get('/:id', requirePermission('sales:read'), saleIdParamValidator, validateRequest, fetchSaleById);
router.patch('/:id/status', requirePermission('sales:update'), updateSaleStatusValidator, validateRequest, updateSaleStatusHandler);
router.post('/:id/payments', requirePermission('sales:update'), recordSalePaymentValidator, validateRequest, recordSalePaymentHandler);

export default router;
