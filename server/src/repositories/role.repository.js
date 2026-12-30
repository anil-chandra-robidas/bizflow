import { query } from '../config/db.js';

function runner(client) {
  return client || { query };
}

export async function findRolesByCompany(companyId, client = null) {
  const db = runner(client);
  const { rows } = await db.query(
    `SELECT r.id,
            r.company_id,
            r.name,
            r.slug,
            r.description,
            r.is_system,
            r.created_at,
            r.updated_at,
            COUNT(DISTINCT cm.id)::int AS member_count,
            COUNT(DISTINCT rp.permission_id)::int AS permission_count
     FROM roles r
     LEFT JOIN company_memberships cm
       ON cm.role_id = r.id
      AND cm.company_id = r.company_id
     LEFT JOIN role_permissions rp ON rp.role_id = r.id
     WHERE r.company_id = $1
     GROUP BY r.id
     ORDER BY r.is_system DESC, LOWER(r.name), r.id`,
    [companyId],
  );
  return rows;
}

export async function findRoleById(companyId, roleId, client = null, { forUpdate = false } = {}) {
  const db = runner(client);
  const lock = forUpdate ? 'FOR UPDATE OF r' : '';
  const { rows } = await db.query(
    `SELECT r.id,
            r.company_id,
            r.name,
            r.slug,
            r.description,
            r.is_system,
            r.created_at,
            r.updated_at
     FROM roles r
     WHERE r.id = $1
       AND r.company_id = $2
     ${lock}
     LIMIT 1`,
    [roleId, companyId],
  );
  return rows[0] || null;
}

export async function findRolePermissions(companyId, roleId, client = null) {
  const db = runner(client);
  const { rows } = await db.query(
    `SELECT p.id, p.code, p.module, p.action, p.description
     FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     JOIN roles r ON r.id = rp.role_id
     WHERE r.id = $1
       AND r.company_id = $2
     ORDER BY p.module, p.action, p.code`,
    [roleId, companyId],
  );
  return rows;
}

export async function findRolePermissionCodes(client, companyId, roleId) {
  const { rows } = await client.query(
    `SELECT p.code
     FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     JOIN roles r ON r.id = rp.role_id
     WHERE r.id = $1
       AND r.company_id = $2
     ORDER BY p.code`,
    [roleId, companyId],
  );
  return rows.map((row) => row.code);
}

export async function findPermissionsByCodes(client, codes) {
  if (!codes.length) return [];
  const { rows } = await client.query(
    `SELECT code
     FROM permissions
     WHERE code = ANY($1::text[])`,
    [codes],
  );
  return rows.map((row) => row.code);
}

export async function findRoleNameConflict(client, companyId, name, slug, excludeRoleId = null) {
  const { rows } = await client.query(
    `SELECT id
     FROM roles
     WHERE company_id = $1
       AND (LOWER(name) = LOWER($2) OR LOWER(slug) = LOWER($3))
       AND ($4::bigint IS NULL OR id <> $4)
     LIMIT 1`,
    [companyId, name, slug, excludeRoleId],
  );
  return rows[0] || null;
}

export async function insertRole(client, { companyId, name, slug, description }) {
  const { rows } = await client.query(
    `INSERT INTO roles (company_id, name, slug, description, is_system)
     VALUES ($1, $2, $3, $4, FALSE)
     RETURNING id, company_id, name, slug, description, is_system, created_at, updated_at`,
    [companyId, name, slug, description],
  );
  return rows[0];
}

export async function updateRole(client, companyId, roleId, { name, slug, description }) {
  const { rows } = await client.query(
    `UPDATE roles
     SET name = $1,
         slug = $2,
         description = $3,
         updated_at = NOW()
     WHERE id = $4
       AND company_id = $5
       AND is_system = FALSE
     RETURNING id, company_id, name, slug, description, is_system, created_at, updated_at`,
    [name, slug, description, roleId, companyId],
  );
  return rows[0] || null;
}

export async function replaceRolePermissions(client, companyId, roleId, codes) {
  await client.query(
    `DELETE FROM role_permissions rp
     USING roles r
     WHERE rp.role_id = r.id
       AND r.id = $1
       AND r.company_id = $2`,
    [roleId, companyId],
  );
  if (codes.length) {
    await client.query(
      `INSERT INTO role_permissions (role_id, permission_id)
       SELECT $1, p.id
       FROM permissions p
       WHERE p.code = ANY($2::text[])`,
      [roleId, codes],
    );
  }
}

export async function deleteRole(client, companyId, roleId) {
  const { rows } = await client.query(
    `DELETE FROM roles
     WHERE id = $1
       AND company_id = $2
       AND is_system = FALSE
     RETURNING id, company_id, name, slug`,
    [roleId, companyId],
  );
  return rows[0] || null;
}

export async function countRoleMemberships(client, companyId, roleId) {
  const db = runner(client);
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM company_memberships
     WHERE company_id = $1
       AND role_id = $2`,
    [companyId, roleId],
  );
  return Number(rows[0].total);
}

export async function findPermissionCatalog() {
  const { rows } = await query(
    `SELECT p.id, p.code, p.module, p.action, p.description
     FROM permissions p
     ORDER BY p.module, p.action, p.code`,
  );
  return rows;
}
