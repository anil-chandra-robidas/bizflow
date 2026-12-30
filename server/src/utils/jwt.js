import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { AppError } from './AppError.js';

const JWT_ALGORITHM = 'HS256';
const COMPANY_SELECTION_EXPIRES_IN = '10m';

export const TOKEN_TYPES = Object.freeze({
  ACCESS: 'access',
  COMPANY_SELECTION: 'company_selection',
});

/**
 * Sign a company-scoped access JWT containing the required tenancy and revocation claims.
 */
export function signAccessToken({ userId, companyId, membershipId, roleId, tokenVersion }) {
  return jwt.sign(
    {
      sub: Number(userId),
      companyId: Number(companyId),
      membershipId: Number(membershipId),
      roleId: Number(roleId),
      tokenVersion: Number(tokenVersion),
      tokenType: TOKEN_TYPES.ACCESS,
    },
    env.jwt.secret,
    {
      algorithm: JWT_ALGORITHM,
      expiresIn: env.jwt.expiresIn,
    },
  );
}

/**
 * Sign a short-lived pre-authentication token used solely for selecting a company
 * when a user belongs to multiple active companies.
 */
export function signCompanySelectionToken({ userId, tokenVersion }) {
  return jwt.sign(
    {
      sub: Number(userId),
      tokenVersion: Number(tokenVersion),
      tokenType: TOKEN_TYPES.COMPANY_SELECTION,
    },
    env.jwt.secret,
    {
      algorithm: JWT_ALGORITHM,
      expiresIn: COMPANY_SELECTION_EXPIRES_IN,
    },
  );
}

/**
 * Verify a JWT using the configured secret and allowed algorithm, mapping JWT
 * errors to safe 401 operational responses without leaking secret material.
 */
export function verifyJwtToken(token) {
  try {
    return jwt.verify(token, env.jwt.secret, {
      algorithms: [JWT_ALGORITHM],
    });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new AppError('Authentication token has expired.', 401);
    }
    throw new AppError('Invalid authentication token.', 401);
  }
}
