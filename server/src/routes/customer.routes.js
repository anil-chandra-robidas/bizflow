import { Router } from 'express';
import {
  createCustomerHandler,
  deleteCustomerHandler,
  fetchCustomerById,
  fetchCustomers,
  updateCustomerHandler,
} from '../controllers/customer.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  createCustomerValidator,
  customerIdParamValidator,
  listCustomersValidator,
  updateCustomerValidator,
} from '../validators/customer.validator.js';

const router = Router();

router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get(
  '/',
  requirePermission('customers:read'),
  listCustomersValidator,
  validateRequest,
  fetchCustomers,
);

router.get(
  '/:id',
  requirePermission('customers:read'),
  customerIdParamValidator,
  validateRequest,
  fetchCustomerById,
);

router.post(
  '/',
  requirePermission('customers:create'),
  createCustomerValidator,
  validateRequest,
  createCustomerHandler,
);

router.put(
  '/:id',
  requirePermission('customers:update'),
  updateCustomerValidator,
  validateRequest,
  updateCustomerHandler,
);

router.delete(
  '/:id',
  requirePermission('customers:delete'),
  customerIdParamValidator,
  validateRequest,
  deleteCustomerHandler,
);

export default router;
