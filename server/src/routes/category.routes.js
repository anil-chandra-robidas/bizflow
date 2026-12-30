import { Router } from 'express';
import {
  createCategoryHandler,
  deleteCategoryHandler,
  fetchCategories,
  fetchCategoryById,
  updateCategoryHandler,
} from '../controllers/category.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  categoryIdParamValidator,
  createCategoryValidator,
  listCategoriesValidator,
  updateCategoryValidator,
} from '../validators/category.validator.js';

const router = Router();

router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get(
  '/',
  requirePermission('categories:read'),
  listCategoriesValidator,
  validateRequest,
  fetchCategories,
);

router.get(
  '/:id',
  requirePermission('categories:read'),
  categoryIdParamValidator,
  validateRequest,
  fetchCategoryById,
);

router.post(
  '/',
  requirePermission('categories:create'),
  createCategoryValidator,
  validateRequest,
  createCategoryHandler,
);

router.put(
  '/:id',
  requirePermission('categories:update'),
  updateCategoryValidator,
  validateRequest,
  updateCategoryHandler,
);

router.delete(
  '/:id',
  requirePermission('categories:delete'),
  categoryIdParamValidator,
  validateRequest,
  deleteCategoryHandler,
);

export default router;
