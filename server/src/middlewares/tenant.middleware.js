import { AppError } from '../utils/AppError.js';

/**
 * Ensure the verified authentication context carries a valid companyId and expose it
 * on req.companyId. Never reads companyId from req.body, req.query, or req.headers.
 */
export function requireCompanyContext(req, _res, next) {
  const companyId = req.auth?.companyId;
  if (!Number.isInteger(Number(companyId)) || Number(companyId) <= 0) {
    return next(new AppError('Verified company context is required.', 401));
  }

  req.companyId = Number(companyId);
  return next();
}

/**
 * Reject requests where a caller attempts to override the authenticated company context
 * via request body, query parameters, or custom headers.
 */
export function rejectClientCompanyOverride(req, _res, next) {
  const authCompanyId = Number(req.auth?.companyId);
  if (!Number.isInteger(authCompanyId) || authCompanyId <= 0) {
    return next(new AppError('Verified company context is required.', 401));
  }

  const candidateValues = [
    req.body?.companyId,
    req.body?.company_id,
    req.query?.companyId,
    req.query?.company_id,
    req.headers?.['x-company-id'],
  ].filter((value) => value !== undefined && value !== null && value !== '');

  for (const candidate of candidateValues) {
    if (Number(candidate) !== authCompanyId) {
      return next(new AppError('Cross-company access or tenant override is forbidden.', 403));
    }
  }

  return next();
}

/**
 * Assert that a resolved entity belongs to the authenticated company.
 */
export function assertSameCompany(resourceCompanyId, authCompanyId, resourceName = 'Resource') {
  if (Number(resourceCompanyId) !== Number(authCompanyId)) {
    throw new AppError(
      `Access denied: ${resourceName.toLowerCase()} belongs to another company.`,
      403,
    );
  }
}

/**
 * Middleware factory for resource-level tenant isolation checks.
 * The loader receives (req, verifiedCompanyId) and should return the resource row
 * (containing company_id) or null if not found.
 */
export function requireCompanyResource(loadResource, { resourceName = 'Resource' } = {}) {
  return async (req, _res, next) => {
    try {
      const verifiedCompanyId = req.auth?.companyId;
      if (!Number.isInteger(Number(verifiedCompanyId)) || Number(verifiedCompanyId) <= 0) {
        throw new AppError('Verified company context is required.', 401);
      }

      const resource = await loadResource(req, Number(verifiedCompanyId));
      if (!resource) {
        throw new AppError(`${resourceName} not found.`, 404);
      }

      assertSameCompany(resource.company_id, verifiedCompanyId, resourceName);
      req.scopedResource = resource;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
