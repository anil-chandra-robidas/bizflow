import { AppError } from '../utils/AppError.js';

/**
 * Require the authenticated company membership to hold one of the specified company-scoped role slugs.
 */
export function requireRole(...allowedRoleSlugs) {
  const normalizedAllowed = new Set(
    allowedRoleSlugs.map((slug) => String(slug).trim().toLowerCase()),
  );

  return (req, _res, next) => {
    if (!req.auth) {
      return next(new AppError('Authentication required.', 401));
    }

    const currentRoleSlug = String(req.auth.role?.slug || '').trim().toLowerCase();
    if (!currentRoleSlug || !normalizedAllowed.has(currentRoleSlug)) {
      return next(new AppError('Insufficient role privileges.', 403));
    }

    return next();
  };
}

/**
 * Require the authenticated user's company-scoped role to possess ALL specified permission codes.
 */
export function requirePermission(...requiredPermissions) {
  return (req, _res, next) => {
    if (!req.auth) {
      return next(new AppError('Authentication required.', 401));
    }

    const permissionSet =
      req.auth.permissionSet instanceof Set
        ? req.auth.permissionSet
        : new Set(req.auth.permissions || []);

    const hasAll = requiredPermissions.every((perm) => permissionSet.has(perm));
    if (!hasAll) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }

    return next();
  };
}

/**
 * Require the authenticated user's company-scoped role to possess AT LEAST ONE of the specified permissions.
 */
export function requireAnyPermission(...allowedPermissions) {
  return (req, _res, next) => {
    if (!req.auth) {
      return next(new AppError('Authentication required.', 401));
    }

    const permissionSet =
      req.auth.permissionSet instanceof Set
        ? req.auth.permissionSet
        : new Set(req.auth.permissions || []);

    const hasAny = allowedPermissions.some((perm) => permissionSet.has(perm));
    if (!hasAny) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }

    return next();
  };
}
