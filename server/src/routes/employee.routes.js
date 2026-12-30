import { Router } from 'express';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import {
  rejectClientCompanyOverride,
  requireCompanyContext,
} from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  archiveEmployeeHandler,
  createEmployeeHandler,
  fetchEmployee,
  fetchEmployees,
  restoreEmployeeHandler,
  updateEmployeeHandler,
  updateEmployeeStatusHandler,
} from '../controllers/employee.controller.js';
import {
  createEmployeeValidator,
  employeeIdParamValidator,
  listEmployeesValidator,
  restoreEmployeeValidator,
  statusEmployeeValidator,
  updateEmployeeValidator,
} from '../validators/employee.validator.js';

const router = Router();
router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get('/', requirePermission('employees:read'), listEmployeesValidator, validateRequest, fetchEmployees);
router.post('/', requirePermission('employees:create'), createEmployeeValidator, validateRequest, createEmployeeHandler);
router.get('/:id', requirePermission('employees:read'), employeeIdParamValidator, validateRequest, fetchEmployee);
router.put('/:id', requirePermission('employees:update'), updateEmployeeValidator, validateRequest, updateEmployeeHandler);
router.patch('/:id/status', requirePermission('employees:update'), statusEmployeeValidator, validateRequest, updateEmployeeStatusHandler);
router.post('/:id/restore', requirePermission('employees:update'), restoreEmployeeValidator, validateRequest, restoreEmployeeHandler);
router.delete('/:id', requirePermission('employees:delete'), employeeIdParamValidator, validateRequest, archiveEmployeeHandler);

export default router;
