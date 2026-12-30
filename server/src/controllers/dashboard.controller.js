import {
  getDashboardNotifications,
  getDashboardRecentActivities,
  getDashboardSalesAnalytics,
  getDashboardSummary,
  searchCompanyWorkspace,
} from '../services/dashboard.service.js';

export async function fetchDashboardSummary(req, res, next) {
  try {
    const data = await getDashboardSummary(req.companyId, req.query);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function fetchSalesAnalytics(req, res, next) {
  try {
    const data = await getDashboardSalesAnalytics(req.companyId, req.query);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function fetchRecentActivities(req, res, next) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 10;
    const data = await getDashboardRecentActivities(req.companyId, { limit });
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function fetchNotifications(req, res, next) {
  try {
    const data = await getDashboardNotifications(req.companyId, req.auth.permissionSet);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function searchWorkspace(req, res, next) {
  try {
    const data = await searchCompanyWorkspace(
      req.companyId,
      req.query.q,
      req.auth.permissionSet,
    );
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}
