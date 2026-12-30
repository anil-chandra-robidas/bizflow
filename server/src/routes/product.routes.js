import { Router } from 'express';
import {
  createProductHandler,
  deleteProductHandler,
  exportProductsHandler,
  fetchProductById,
  fetchProducts,
  updateProductHandler,
} from '../controllers/product.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  createProductValidator,
  listProductsValidator,
  productIdParamValidator,
  updateProductValidator,
} from '../validators/product.validator.js';

const router = Router();

router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get(
  '/',
  requirePermission('products:read'),
  listProductsValidator,
  validateRequest,
  fetchProducts,
);

router.get(
  '/export',
  requirePermission('products:read'),
  listProductsValidator,
  validateRequest,
  exportProductsHandler,
);

router.get(
  '/:id',
  requirePermission('products:read'),
  productIdParamValidator,
  validateRequest,
  fetchProductById,
);

router.post(
  '/',
  requirePermission('products:create'),
  createProductValidator,
  validateRequest,
  createProductHandler,
);

router.put(
  '/:id',
  requirePermission('products:update'),
  updateProductValidator,
  validateRequest,
  updateProductHandler,
);

router.delete(
  '/:id',
  requirePermission('products:delete'),
  productIdParamValidator,
  validateRequest,
  deleteProductHandler,
);

export default router;
