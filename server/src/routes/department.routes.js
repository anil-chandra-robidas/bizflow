import { Router } from 'express';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  archiveDepartmentHandler,
  createDepartmentHandler,
  fetchDepartment,
  fetchDepartments,
  updateDepartmentHandler,
} from '../controllers/department.controller.js';
import {
  departmentCreateValidator,
  departmentIdParamValidator,
  departmentUpdateValidator,
  listDepartmentsValidator,
} from '../validators/department.validator.js';

const router = Router();
router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);
router.get('/', requirePermission('departments:read'), listDepartmentsValidator, validateRequest, fetchDepartments);
router.post('/', requirePermission('departments:create'), departmentCreateValidator, validateRequest, createDepartmentHandler);
router.get('/:id', requirePermission('departments:read'), departmentIdParamValidator, validateRequest, fetchDepartment);
router.put('/:id', requirePermission('departments:update'), departmentUpdateValidator, validateRequest, updateDepartmentHandler);
router.delete('/:id', requirePermission('departments:delete'), departmentIdParamValidator, validateRequest, archiveDepartmentHandler);

export default router;
