import {
  findPermissionsByRoleAndCompany,
  findSessionContext,
} from '../repositories/auth.repository.js';
import { toCompanySummary, toMembershipSummary, toSafeUser } from '../services/auth.service.js';
import { AppError } from '../utils/AppError.js';
import { TOKEN_TYPES, verifyJwtToken } from '../utils/jwt.js';

function isPositiveInt(value) {
  return Number.isInteger(Number(value)) && Number(value) > 0;
}

/**
 * Extract a Bearer token from the Authorization header if present.
 */
export function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') {
    return null;
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return null;
  }

  return parts[1];
}

/**
 * Authenticate a company-scoped JWT and validate live DB state:
 * - token signature & expiration
 * - tokenVersion matches users.token_version
 * - user exists, not deleted, and status === 'active'
 * - company_membership exists, belongs to (user, company), and status === 'active'
 * - company exists, not deleted, and is_active === true
 * - loads live company-scoped role permissions
 */
export async function authenticate(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError('Authentication required.', 401);
    }

    const decoded = verifyJwtToken(token);

    if (decoded.tokenType === TOKEN_TYPES.COMPANY_SELECTION) {
      throw new AppError('Company selection is required before accessing this resource.', 401);
    }

    if (
      !isPositiveInt(decoded.sub) ||
      !isPositiveInt(decoded.companyId) ||
      !isPositiveInt(decoded.membershipId) ||
      !isPositiveInt(decoded.roleId) ||
      !isPositiveInt(decoded.tokenVersion)
    ) {
      throw new AppError('Invalid authentication token claims.', 401);
    }

    const userId = Number(decoded.sub);
    const companyId = Number(decoded.companyId);
    const membershipId = Number(decoded.membershipId);
    const roleId = Number(decoded.roleId);
    const tokenVersion = Number(decoded.tokenVersion);

    const session = await findSessionContext(userId, companyId, membershipId);
    if (!session) {
      throw new AppError('Invalid authentication session.', 401);
    }

    if (Number(session.token_version) !== tokenVersion) {
      throw new AppError('Session has been invalidated. Please log in again.', 401);
    }

    if (session.user_status !== 'active') {
      throw new AppError('User account is inactive or suspended.', 403);
    }

    if (!session.membership_id || session.membership_status !== 'active') {
      throw new AppError('Company membership is inactive or suspended.', 403);
    }

    if (!session.company_id || session.company_deleted_at || session.company_is_active !== true) {
      throw new AppError('Company account is inactive.', 403);
    }

    if (!session.role_id || Number(session.membership_role_id) !== roleId) {
      throw new AppError('Role assignment has changed. Please log in again.', 401);
    }

    const permissions = await findPermissionsByRoleAndCompany(session.role_id, session.company_id);
    const safeUser = toSafeUser(session);
    const company = toCompanySummary(session);
    const membership = toMembershipSummary(session);

    req.auth = {
      userId,
      companyId,
      membershipId,
      roleId,
      tokenVersion,
      user: safeUser,
      company,
      membership,
      role: membership.role,
      permissions,
      permissionSet: new Set(permissions),
    };
    req.companyId = companyId;
    req.user = {
      ...safeUser,
      companyId,
      membershipId,
      roleId,
      role: membership.role,
      permissions,
    };

    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Reusable guard verifying that an authenticated request holds an active membership
 * in an active company.
 */
export function requireActiveMembership(req, _res, next) {
  if (!req.auth) {
    return next(new AppError('Authentication required.', 401));
  }

  if (req.auth.user?.status !== 'active') {
    return next(new AppError('User account is inactive or suspended.', 403));
  }

  if (req.auth.membership?.status !== 'active') {
    return next(new AppError('Company membership is inactive or suspended.', 403));
  }

  if (!req.auth.company?.isActive) {
    return next(new AppError('Company account is inactive.', 403));
  }

  return next();
}
