import {
  changePassword,
  getCompanySettings,
  getProfile,
  updateCompany,
  updateProfile,
} from '../services/settings.service.js';

export async function fetchCompanySettings(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getCompanySettings(req.companyId) });
  } catch (error) {
    next(error);
  }
}

export async function updateCompanySettingsHandler(req, res, next) {
  try {
    const data = await updateCompany(req.companyId, req.auth.userId, req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ success: true, message: 'Company settings updated.', data });
  } catch (error) {
    next(error);
  }
}

export async function fetchProfile(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getProfile(req.auth.userId) });
  } catch (error) {
    next(error);
  }
}

export async function updateProfileHandler(req, res, next) {
  try {
    const data = await updateProfile(req.auth.userId, req.body);
    res.status(200).json({ success: true, message: 'Profile updated.', data });
  } catch (error) {
    next(error);
  }
}

export async function changePasswordHandler(req, res, next) {
  try {
    const data = await changePassword(req.auth.userId, req.body);
    res.status(200).json({ success: true, message: 'Password changed. Other sessions are invalidated.', data });
  } catch (error) {
    next(error);
  }
}
