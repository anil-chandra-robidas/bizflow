import { Router } from 'express';
import {
  createExpense,
  createIncome,
  fetchExpenseById,
  fetchExpenses,
  fetchFinanceOverview,
  fetchIncome,
  fetchIncomeById,
} from '../controllers/finance.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import { rejectClientCompanyOverride, requireCompanyContext } from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  createExpenseValidator,
  createIncomeValidator,
  financeIdParamValidator,
  listFinanceValidator,
} from '../validators/finance.validator.js';

const router = Router();

router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get('/overview', requirePermission('finance:read'), fetchFinanceOverview);
router.get('/income', requirePermission('finance:read'), listFinanceValidator, validateRequest, fetchIncome);
router.get('/income/:id', requirePermission('finance:read'), financeIdParamValidator, validateRequest, fetchIncomeById);
router.post('/income', requirePermission('finance:create'), createIncomeValidator, validateRequest, createIncome);
router.get('/expenses', requirePermission('finance:read'), listFinanceValidator, validateRequest, fetchExpenses);
router.get('/expenses/:id', requirePermission('finance:read'), financeIdParamValidator, validateRequest, fetchExpenseById);
router.post('/expenses', requirePermission('finance:create'), createExpenseValidator, validateRequest, createExpense);

export default router;
