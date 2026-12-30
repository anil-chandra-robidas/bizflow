import { extractBearerToken } from '../middlewares/auth.middleware.js';
import {
  getCurrentAuthProfile,
  loginUser,
  logoutUser,
  selectCompanyForUser,
  switchCompanyForUser,
} from '../services/auth.service.js';

export async function login(req, res, next) {
  try {
    const result = await loginUser({
      email: req.body.email,
      password: req.body.password,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function selectCompany(req, res, next) {
  try {
    const selectionToken =
      typeof req.body.selectionToken === 'string' && req.body.selectionToken.trim()
        ? req.body.selectionToken.trim()
        : extractBearerToken(req);

    const result = await selectCompanyForUser({
      selectionToken,
      companyId: req.body.companyId,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function switchCompany(req, res, next) {
  try {
    const result = await switchCompanyForUser({
      authenticatedUserId: req.auth.userId,
      companyId: req.body.companyId,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMe(req, res, next) {
  try {
    const result = await getCurrentAuthProfile(req.auth);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const result = await logoutUser(req.auth.userId);

    res.status(200).json({
      success: true,
      message: 'Logged out successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
