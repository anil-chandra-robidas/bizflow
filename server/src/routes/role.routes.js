import { Router } from 'express';
import {
  createCompanyRoleHandler,
  deleteCompanyRoleHandler,
  fetchCompanyRole,
  fetchCompanyRoles,
  fetchPermissionCatalog,
  updateCompanyRoleHandler,
  updateCompanyRolePermissions,
} from '../controllers/role.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requireAnyPermission, requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  createRoleValidator,
  replaceRolePermissionsValidator,
  roleIdParamValidator,
  updateRoleValidator,
} from '../validators/role.validator.js';

const router = Router();
router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get('/', requireAnyPermission('users:manage', 'roles:manage'), fetchCompanyRoles);
router.get('/permissions', requirePermission('roles:manage'), fetchPermissionCatalog);
router.post('/', requirePermission('roles:manage'), createRoleValidator, validateRequest, createCompanyRoleHandler);
router.get('/:id', requireAnyPermission('users:manage', 'roles:manage'), roleIdParamValidator, validateRequest, fetchCompanyRole);
router.get('/:id/permissions', requireAnyPermission('users:manage', 'roles:manage'), roleIdParamValidator, validateRequest, fetchCompanyRole);
router.patch('/:id', requirePermission('roles:manage'), updateRoleValidator, validateRequest, updateCompanyRoleHandler);
router.put('/:id/permissions', requirePermission('roles:manage'), replaceRolePermissionsValidator, validateRequest, updateCompanyRolePermissions);
router.delete('/:id', requirePermission('roles:manage'), roleIdParamValidator, validateRequest, deleteCompanyRoleHandler);

export default router;
