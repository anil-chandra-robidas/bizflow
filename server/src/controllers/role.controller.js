import {
  createCompanyRole,
  deleteCompanyRole,
  getCompanyRole,
  listCompanyRoles,
  listPermissions,
  replaceCompanyRolePermissions,
  updateCompanyRole,
} from '../services/role.service.js';

export async function fetchCompanyRoles(req, res, next) {
  try {
    const roles = await listCompanyRoles(req.companyId);
    res.status(200).json({ success: true, data: { roles } });
  } catch (error) {
    next(error);
  }
}

export async function fetchCompanyRole(req, res, next) {
  try {
    const role = await getCompanyRole(req.companyId, Number(req.params.id));
    res.status(200).json({ success: true, data: { role } });
  } catch (error) {
    next(error);
  }
}

export async function fetchPermissionCatalog(_req, res, next) {
  try {
    const permissions = await listPermissions();
    res.status(200).json({ success: true, data: { permissions } });
  } catch (error) {
    next(error);
  }
}

export async function createCompanyRoleHandler(req, res, next) {
  try {
    const role = await createCompanyRole(
      req.companyId,
      req.auth.userId,
      req.auth.membershipId,
      req.body,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(201).json({
      success: true,
      message: 'Role created successfully.',
      data: { role },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCompanyRoleHandler(req, res, next) {
  try {
    const role = await updateCompanyRole(
      req.companyId,
      req.auth.userId,
      req.auth.membershipId,
      Number(req.params.id),
      req.body,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({
      success: true,
      message: 'Role updated successfully.',
      data: { role },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCompanyRolePermissions(req, res, next) {
  try {
    const role = await replaceCompanyRolePermissions(
      req.companyId,
      req.auth.userId,
      req.auth.membershipId,
      Number(req.params.id),
      req.body.permissionCodes,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({
      success: true,
      message: 'Role permissions updated successfully.',
      data: { role },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteCompanyRoleHandler(req, res, next) {
  try {
    const data = await deleteCompanyRole(
      req.companyId,
      req.auth.userId,
      req.auth.membershipId,
      Number(req.params.id),
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({
      success: true,
      message: 'Role deleted successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}
