import {
  assignCompanyRole,
  changeCompanyMembershipStatus,
  getCompanyUser,
  listCompanyUsers,
  removeCompanyMembership,
} from '../services/user.service.js';

export async function fetchCompanyUsers(req, res, next) {
  try {
    const data = await listCompanyUsers(req.companyId, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function fetchCompanyUser(req, res, next) {
  try {
    const membership = await getCompanyUser(req.companyId, Number(req.params.id));
    res.status(200).json({ success: true, data: { membership } });
  } catch (error) {
    next(error);
  }
}

export async function updateCompanyUserRole(req, res, next) {
  try {
    const membership = await assignCompanyRole(
      req.companyId,
      req.auth.userId,
      req.auth.membershipId,
      Number(req.params.id),
      Number(req.body.roleId),
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({
      success: true,
      message: 'Company role updated successfully.',
      data: { membership },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCompanyUserStatus(req, res, next) {
  try {
    const membership = await changeCompanyMembershipStatus(
      req.companyId,
      req.auth.userId,
      req.auth.membershipId,
      Number(req.params.id),
      req.body.status,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({
      success: true,
      message: 'Company membership status updated successfully.',
      data: { membership },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteCompanyUserMembership(req, res, next) {
  try {
    const data = await removeCompanyMembership(
      req.companyId,
      req.auth.userId,
      req.auth.membershipId,
      Number(req.params.id),
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({
      success: true,
      message: 'Company membership removed successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}
