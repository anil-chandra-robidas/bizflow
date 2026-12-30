import { query } from '../config/db.js';

/**
 * Look up an active (non-deleted) user by email for credential verification.
 * Includes password_hash for bcrypt comparison only — never serialize this row directly.
 */
export async function findUserByEmailForLogin(email) {
  const { rows } = await query(
    `SELECT id,
            full_name,
            email,
            password_hash,
            phone,
            avatar_url,
            status,
            two_factor_enabled,
            token_version,
            last_login_at
     FROM users
     WHERE LOWER(email) = LOWER($1)
       AND deleted_at IS NULL
     LIMIT 1`,
    [email],
  );
  return rows[0] || null;
}

/**
 * Look up safe user profile fields for an active (non-deleted) user by ID.
 */
export async function findUserById(userId) {
  const { rows } = await query(
    `SELECT id,
            full_name,
            email,
            phone,
            avatar_url,
            status,
            two_factor_enabled,
            token_version,
            last_login_at
     FROM users
     WHERE id = $1
       AND deleted_at IS NULL
     LIMIT 1`,
    [userId],
  );
  return rows[0] || null;
}

/**
 * List all active company memberships (with active companies and company-scoped roles)
 * belonging to a given user.
 */
export async function findActiveMembershipsByUserId(userId) {
  const { rows } = await query(
    `SELECT cm.id AS membership_id,
            cm.user_id,
            cm.company_id,
            cm.role_id,
            cm.status AS membership_status,
            c.name AS company_name,
            c.slug AS company_slug,
            c.currency_code,
            c.default_tax_rate,
            c.timezone,
            c.subscription_plan,
            c.subscription_status,
            c.is_active AS company_is_active,
            r.name AS role_name,
            r.slug AS role_slug
     FROM company_memberships cm
     JOIN companies c ON c.id = cm.company_id
     JOIN roles r ON r.id = cm.role_id AND r.company_id = cm.company_id
     WHERE cm.user_id = $1
       AND cm.status = 'active'
       AND c.deleted_at IS NULL
       AND c.is_active = TRUE
     ORDER BY cm.id ASC`,
    [userId],
  );
  return rows;
}

/**
 * Fetch a specific active company membership for (user_id, company_id) where
 * both the membership and target company are active and non-deleted.
 */
export async function findActiveMembershipForUserAndCompany(userId, companyId) {
  const { rows } = await query(
    `SELECT cm.id AS membership_id,
            cm.user_id,
            cm.company_id,
            cm.role_id,
            cm.status AS membership_status,
            c.name AS company_name,
            c.slug AS company_slug,
            c.currency_code,
            c.default_tax_rate,
            c.timezone,
            c.subscription_plan,
            c.subscription_status,
            c.is_active AS company_is_active,
            r.name AS role_name,
            r.slug AS role_slug
     FROM company_memberships cm
     JOIN companies c ON c.id = cm.company_id
     JOIN roles r ON r.id = cm.role_id AND r.company_id = cm.company_id
     WHERE cm.user_id = $1
       AND cm.company_id = $2
       AND cm.status = 'active'
       AND c.deleted_at IS NULL
       AND c.is_active = TRUE
     LIMIT 1`,
    [userId, companyId],
  );
  return rows[0] || null;
}

/**
 * Load all permission codes assigned to a company-scoped role.
 */
export async function findPermissionsByRoleAndCompany(roleId, companyId) {
  const { rows } = await query(
    `SELECT p.code
     FROM roles r
     JOIN role_permissions rp ON rp.role_id = r.id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE r.id = $1
       AND r.company_id = $2
     ORDER BY p.code ASC`,
    [roleId, companyId],
  );
  return rows.map((row) => row.code);
}

/**
 * Load live authentication, membership, company, and role state for an authenticated request.
 * Checks status values in middleware so distinct 401/403 responses can be returned safely.
 */
export async function findSessionContext(userId, companyId, membershipId) {
  const { rows } = await query(
    `SELECT u.id AS user_id,
            u.full_name,
            u.email,
            u.phone,
            u.avatar_url,
            u.status AS user_status,
            u.two_factor_enabled,
            u.token_version,
            u.last_login_at,
            cm.id AS membership_id,
            cm.company_id AS membership_company_id,
            cm.role_id AS membership_role_id,
            cm.status AS membership_status,
            c.id AS company_id,
            c.name AS company_name,
            c.slug AS company_slug,
            c.currency_code,
            c.default_tax_rate,
            c.timezone,
            c.subscription_plan,
            c.subscription_status,
            c.is_active AS company_is_active,
            c.deleted_at AS company_deleted_at,
            r.id AS role_id,
            r.name AS role_name,
            r.slug AS role_slug
     FROM users u
     LEFT JOIN company_memberships cm
       ON cm.id = $3
      AND cm.user_id = u.id
      AND cm.company_id = $2
     LEFT JOIN companies c
       ON c.id = cm.company_id
     LEFT JOIN roles r
       ON r.id = cm.role_id
      AND r.company_id = cm.company_id
     WHERE u.id = $1
       AND u.deleted_at IS NULL
     LIMIT 1`,
    [userId, companyId, membershipId],
  );
  return rows[0] || null;
}

/**
 * Record the latest successful login timestamp on the user record.
 */
export async function updateLastLoginAt(userId) {
  await query(
    `UPDATE users
     SET last_login_at = NOW()
     WHERE id = $1
       AND deleted_at IS NULL`,
    [userId],
  );
}

/**
 * Increment token_version to revoke all previously issued JWTs for a user.
 */
export async function incrementTokenVersion(userId) {
  const { rows } = await query(
    `UPDATE users
     SET token_version = token_version + 1
     WHERE id = $1
       AND deleted_at IS NULL
     RETURNING token_version`,
    [userId],
  );
  return rows[0] || null;
}
