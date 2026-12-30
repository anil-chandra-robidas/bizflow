import { Router } from 'express';
import {
  getMe,
  login,
  logout,
  selectCompany,
  switchCompany,
} from '../controllers/auth.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requireCompanyContext } from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  loginValidator,
  selectCompanyValidator,
  switchCompanyValidator,
} from '../validators/auth.validator.js';

const router = Router();

router.post('/login', loginValidator, validateRequest, login);
router.post('/select-company', selectCompanyValidator, validateRequest, selectCompany);
router.post(
  '/switch-company',
  authenticate,
  requireActiveMembership,
  requireCompanyContext,
  switchCompanyValidator,
  validateRequest,
  switchCompany,
);
router.get('/me', authenticate, requireActiveMembership, requireCompanyContext, getMe);
router.post('/logout', authenticate, requireActiveMembership, requireCompanyContext, logout);

export default router;
