import { query } from '../config/db.js';

function runner(client) {
  return client || { query };
}

export async function lockCompanyForAdminMutation(client, companyId) {
  const { rows } = await client.query(
    `SELECT id
     FROM companies
     WHERE id = $1
       AND is_active = TRUE
       AND deleted_at IS NULL
     FOR UPDATE`,
    [companyId],
  );
  return rows[0] || null;
}

export async function findCurrentActorPermissions(client, companyId, membershipId, userId) {
  const { rows } = await client.query(
    `SELECT p.code
     FROM company_memberships cm
     JOIN users u
       ON u.id = cm.user_id
      AND u.status = 'active'
      AND u.deleted_at IS NULL
     JOIN companies c
       ON c.id = cm.company_id
      AND c.is_active = TRUE
      AND c.deleted_at IS NULL
     JOIN role_permissions rp ON rp.role_id = cm.role_id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE cm.id = $1
       AND cm.company_id = $2
       AND cm.user_id = $3
       AND cm.status = 'active'
     ORDER BY p.code`,
    [membershipId, companyId, userId],
  );
  return rows.map((row) => row.code);
}

export async function findMembershipsByCompany(companyId, {
  search = '',
  status = 'all',
  roleId = null,
  sortBy = 'name',
  sortOrder = 'asc',
  limit = 20,
  offset = 0,
} = {}) {
  const params = [companyId];
  const conditions = [
    'cm.company_id = $1',
    'u.deleted_at IS NULL',
  ];

  if (status !== 'all') {
    if (status === 'members') {
      conditions.push(`cm.status IN ('active', 'suspended')`);
    } else {
      params.push(status);
      conditions.push(`cm.status = $${params.length}`);
    }
  }
  if (roleId) {
    params.push(roleId);
    conditions.push(`cm.role_id = $${params.length}`);
  }
  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const searchParam = `$${params.length}`;
    conditions.push(`(u.full_name ILIKE ${searchParam} OR u.email ILIKE ${searchParam})`);
  }

  const where = conditions.join(' AND ');
  const count = await query(
    `SELECT COUNT(*)::int AS total
     FROM company_memberships cm
     JOIN users u ON u.id = cm.user_id
     WHERE ${where}`,
    params,
  );

  const sortColumns = {
    name: 'LOWER(u.full_name)',
    email: 'LOWER(u.email)',
    role: 'LOWER(r.name)',
    status: 'cm.status',
    joinedAt: 'cm.created_at',
  };
  const sort = sortColumns[sortBy] || sortColumns.name;
  const direction = sortOrder === 'desc' ? 'DESC' : 'ASC';
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT cm.id AS membership_id,
            cm.user_id,
            cm.company_id,
            cm.role_id,
            cm.status AS membership_status,
            cm.created_at AS joined_at,
            cm.updated_at AS membership_updated_at,
            u.full_name,
            u.email,
            r.name AS role_name,
            r.slug AS role_slug,
            r.is_system AS role_is_system
     FROM company_memberships cm
     JOIN users u ON u.id = cm.user_id
     JOIN roles r
       ON r.id = cm.role_id
      AND r.company_id = cm.company_id
     WHERE ${where}
     ORDER BY ${sort} ${direction}, cm.id ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return { rows, total: count.rows[0].total };
}

export async function findMembershipById(companyId, membershipId, client = null, { forUpdate = false } = {}) {
  const db = runner(client);
  const lock = forUpdate ? 'FOR UPDATE OF cm' : '';
  const { rows } = await db.query(
    `SELECT cm.id AS membership_id,
            cm.user_id,
            cm.company_id,
            cm.role_id,
            cm.status AS membership_status,
            cm.created_at AS joined_at,
            cm.updated_at AS membership_updated_at,
            u.full_name,
            u.email,
            u.phone,
            u.avatar_url,
            r.name AS role_name,
            r.slug AS role_slug,
            r.is_system AS role_is_system
     FROM company_memberships cm
     JOIN users u
       ON u.id = cm.user_id
      AND u.deleted_at IS NULL
     JOIN roles r
       ON r.id = cm.role_id
      AND r.company_id = cm.company_id
     WHERE cm.id = $1
       AND cm.company_id = $2
     ${lock}
     LIMIT 1`,
    [membershipId, companyId],
  );
  return rows[0] || null;
}

export async function findMembershipActivity(companyId, membershipId, client = null) {
  const db = runner(client);
  const { rows } = await db.query(
    `SELECT al.id,
            al.action,
            al.description,
            al.created_at,
            actor.full_name AS actor_name
     FROM activity_logs al
     LEFT JOIN users actor ON actor.id = al.user_id
     WHERE al.company_id = $1
       AND al.entity_type = 'company_membership'
       AND al.entity_id = $2
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT 20`,
    [companyId, membershipId],
  );
  return rows;
}

export async function updateMembershipRole(client, companyId, membershipId, roleId) {
  const { rows } = await client.query(
    `UPDATE company_memberships
     SET role_id = $1,
         updated_at = NOW()
     WHERE id = $2
       AND company_id = $3
     RETURNING id, user_id, company_id, role_id, status, created_at, updated_at`,
    [roleId, membershipId, companyId],
  );
  return rows[0] || null;
}

export async function updateMembershipStatus(client, companyId, membershipId, status) {
  const { rows } = await client.query(
    `UPDATE company_memberships
     SET status = $1,
         updated_at = NOW()
     WHERE id = $2
       AND company_id = $3
     RETURNING id, user_id, company_id, role_id, status, created_at, updated_at`,
    [status, membershipId, companyId],
  );
  return rows[0] || null;
}

export async function deleteMembership(client, companyId, membershipId) {
  const { rows } = await client.query(
    `DELETE FROM company_memberships
     WHERE id = $1
       AND company_id = $2
     RETURNING id, user_id, company_id, role_id, status, created_at`,
    [membershipId, companyId],
  );
  return rows[0] || null;
}

export async function countActivePermissionHolders(client, companyId) {
  const { rows } = await client.query(
    `SELECT p.code, COUNT(DISTINCT cm.id)::int AS member_count
     FROM permissions p
     LEFT JOIN role_permissions rp ON rp.permission_id = p.id
     LEFT JOIN roles r ON r.id = rp.role_id AND r.company_id = $1
     LEFT JOIN company_memberships cm
       ON cm.role_id = r.id
      AND cm.company_id = $1
      AND cm.status = 'active'
     LEFT JOIN users u
       ON u.id = cm.user_id
      AND u.status = 'active'
      AND u.deleted_at IS NULL
     WHERE p.code IN ('users:manage', 'roles:manage')
       AND (cm.id IS NULL OR u.id IS NOT NULL)
     GROUP BY p.code`,
    [companyId],
  );
  return new Map(rows.map((row) => [row.code, Number(row.member_count)]));
}

export async function findMembershipRolePermissionCodes(client, companyId, membershipId) {
  const { rows } = await client.query(
    `SELECT p.code
     FROM company_memberships cm
     JOIN role_permissions rp ON rp.role_id = cm.role_id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE cm.id = $1
       AND cm.company_id = $2
     ORDER BY p.code`,
    [membershipId, companyId],
  );
  return rows.map((row) => row.code);
}
