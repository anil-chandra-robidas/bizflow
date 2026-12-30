import { Router } from 'express';
import {
  deleteCompanyUserMembership,
  fetchCompanyUser,
  fetchCompanyUsers,
  updateCompanyUserRole,
  updateCompanyUserStatus,
} from '../controllers/user.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  listCompanyUsersValidator,
  updateUserRoleValidator,
  updateUserStatusValidator,
  userIdParamValidator,
} from '../validators/user.validator.js';

const router = Router();
router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get('/', requirePermission('users:manage'), listCompanyUsersValidator, validateRequest, fetchCompanyUsers);
router.get('/:id', requirePermission('users:manage'), userIdParamValidator, validateRequest, fetchCompanyUser);
router.patch('/:id/role', requirePermission('users:manage'), updateUserRoleValidator, validateRequest, updateCompanyUserRole);
router.patch('/:id/status', requirePermission('users:manage'), updateUserStatusValidator, validateRequest, updateCompanyUserStatus);
router.delete('/:id', requirePermission('users:manage'), userIdParamValidator, validateRequest, deleteCompanyUserMembership);

export default router;
