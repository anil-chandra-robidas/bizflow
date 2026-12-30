import bcrypt from 'bcryptjs';
import {
  findActiveMembershipForUserAndCompany,
  findActiveMembershipsByUserId,
  findPermissionsByRoleAndCompany,
  findUserByEmailForLogin,
  findUserById,
  incrementTokenVersion,
  updateLastLoginAt,
} from '../repositories/auth.repository.js';
import { AppError } from '../utils/AppError.js';
import {
  signAccessToken,
  signCompanySelectionToken,
  TOKEN_TYPES,
  verifyJwtToken,
} from '../utils/jwt.js';

// Precomputed valid bcrypt hash used to equalize password verification timing for unknown emails.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('bizflow-timing-equalizer-placeholder', 10);

export function toSafeUser(row) {
  return {
    id: Number(row.id ?? row.user_id),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || null,
    avatarUrl: row.avatar_url || null,
    status: row.status ?? row.user_status,
    twoFactorEnabled: Boolean(row.two_factor_enabled),
    lastLoginAt: row.last_login_at || null,
  };
}

export function toCompanySummary(row) {
  return {
    id: Number(row.company_id),
    name: row.company_name,
    slug: row.company_slug,
    currencyCode: row.currency_code,
    defaultTaxRate: Number(row.default_tax_rate),
    timezone: row.timezone,
    subscriptionPlan: row.subscription_plan,
    subscriptionStatus: row.subscription_status,
    isActive: Boolean(row.company_is_active),
  };
}

export function toMembershipSummary(row) {
  return {
    id: Number(row.membership_id),
    status: row.membership_status,
    role: {
      id: Number(row.role_id),
      name: row.role_name,
      slug: row.role_slug,
    },
  };
}

function toAvailableCompanyOption(row) {
  return {
    companyId: Number(row.company_id),
    membershipId: Number(row.membership_id),
    name: row.company_name,
    slug: row.company_slug,
    currencyCode: row.currency_code,
    subscriptionPlan: row.subscription_plan,
    role: {
      id: Number(row.role_id),
      name: row.role_name,
      slug: row.role_slug,
    },
  };
}

async function buildCompanySessionPayload(user, membership) {
  const permissions = await findPermissionsByRoleAndCompany(
    membership.role_id,
    membership.company_id,
  );

  const token = signAccessToken({
    userId: user.id ?? user.user_id,
    companyId: membership.company_id,
    membershipId: membership.membership_id,
    roleId: membership.role_id,
    tokenVersion: user.token_version,
  });

  return {
    requiresCompanySelection: false,
    token,
    user: toSafeUser(user),
    company: toCompanySummary(membership),
    membership: toMembershipSummary(membership),
    permissions,
  };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await findUserByEmailForLogin(normalizedEmail);

  const passwordHash = user?.password_hash || DUMMY_PASSWORD_HASH;
  const passwordMatches = await bcrypt.compare(password, passwordHash);

  if (!user || !passwordMatches) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (user.status !== 'active') {
    throw new AppError('User account is inactive or suspended.', 403);
  }

  const memberships = await findActiveMembershipsByUserId(user.id);
  if (memberships.length === 0) {
    throw new AppError('No active company membership found for this account.', 403);
  }

  await updateLastLoginAt(user.id);

  if (memberships.length === 1) {
    return buildCompanySessionPayload(user, memberships[0]);
  }

  const selectionToken = signCompanySelectionToken({
    userId: user.id,
    tokenVersion: user.token_version,
  });

  return {
    requiresCompanySelection: true,
    selectionToken,
    user: toSafeUser(user),
    companies: memberships.map(toAvailableCompanyOption),
  };
}

export async function selectCompanyForUser({ selectionToken, companyId }) {
  const decoded = verifyJwtToken(selectionToken);

  if (
    decoded.tokenType !== TOKEN_TYPES.COMPANY_SELECTION ||
    !Number.isInteger(Number(decoded.sub)) ||
    Number(decoded.sub) <= 0 ||
    !Number.isInteger(Number(decoded.tokenVersion)) ||
    Number(decoded.tokenVersion) <= 0
  ) {
    throw new AppError('Invalid company selection token.', 401);
  }

  const user = await findUserById(Number(decoded.sub));
  if (!user || Number(user.token_version) !== Number(decoded.tokenVersion)) {
    throw new AppError('Session has been invalidated. Please log in again.', 401);
  }

  if (user.status !== 'active') {
    throw new AppError('User account is inactive or suspended.', 403);
  }

  const membership = await findActiveMembershipForUserAndCompany(user.id, Number(companyId));
  if (!membership) {
    throw new AppError('You do not have an active membership for the selected company.', 403);
  }

  return buildCompanySessionPayload(user, membership);
}

export async function switchCompanyForUser({ authenticatedUserId, companyId }) {
  const user = await findUserById(Number(authenticatedUserId));
  if (!user) {
    throw new AppError('Authentication required.', 401);
  }

  if (user.status !== 'active') {
    throw new AppError('User account is inactive or suspended.', 403);
  }

  const membership = await findActiveMembershipForUserAndCompany(user.id, Number(companyId));
  if (!membership) {
    throw new AppError('You do not have an active membership for the requested company.', 403);
  }

  return buildCompanySessionPayload(user, membership);
}

export async function getCurrentAuthProfile(authContext) {
  const memberships = await findActiveMembershipsByUserId(authContext.userId);

  return {
    user: authContext.user,
    company: authContext.company,
    membership: authContext.membership,
    permissions: authContext.permissions,
    availableCompanies: memberships.map(toAvailableCompanyOption),
  };
}

export async function logoutUser(authenticatedUserId) {
  const updated = await incrementTokenVersion(Number(authenticatedUserId));
  if (!updated) {
    throw new AppError('User account not found.', 404);
  }
  return { loggedOut: true };
}
