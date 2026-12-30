import { Router } from 'express';
import {
  changePasswordHandler,
  fetchCompanySettings,
  fetchProfile,
  updateCompanySettingsHandler,
  updateProfileHandler,
} from '../controllers/settings.controller.js';
import { authenticate, requireActiveMembership } from '../middlewares/auth.middleware.js';
import { requirePermission } from '../middlewares/authorize.middleware.js';
import { rejectClientCompanyOverride, requireCompanyContext } from '../middlewares/tenant.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  changePasswordValidator,
  updateCompanyValidator,
  updateProfileValidator,
} from '../validators/settings.validator.js';

const router = Router();

router.use(authenticate, requireActiveMembership, requireCompanyContext, rejectClientCompanyOverride);

router.get('/company', requirePermission('settings:manage'), fetchCompanySettings);
router.put('/company', requirePermission('settings:manage'), updateCompanyValidator, validateRequest, updateCompanySettingsHandler);
router.get('/profile', fetchProfile);
router.put('/profile', updateProfileValidator, validateRequest, updateProfileHandler);
router.post('/security/password', changePasswordValidator, validateRequest, changePasswordHandler);

export default router;
