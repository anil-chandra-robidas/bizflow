import { query } from '../config/db.js';

function runner(client) {
  return client || { query };
}

export async function findDepartmentById(companyId, departmentId, client = null, { forUpdate = false } = {}) {
  const db = runner(client);
  if (forUpdate) {
    const { rows } = await db.query(
      `SELECT d.*
       FROM departments d
       WHERE d.id = $1
         AND d.company_id = $2
         AND d.deleted_at IS NULL
       FOR UPDATE OF d
       LIMIT 1`,
      [departmentId, companyId],
    );
    return rows[0] || null;
  }
  const lock = forUpdate ? 'FOR UPDATE OF d' : '';
  const { rows } = await db.query(
    `SELECT d.*,
            m.id AS manager_id,
            m.full_name AS manager_name,
            m.designation AS manager_designation,
            COUNT(e.id) FILTER (
              WHERE e.deleted_at IS NULL AND e.status = 'active'
            )::int AS active_headcount
     FROM departments d
     LEFT JOIN employees m
       ON m.id = d.manager_employee_id
      AND m.company_id = d.company_id
      AND m.deleted_at IS NULL
     LEFT JOIN employees e
       ON e.department_id = d.id
      AND e.company_id = d.company_id
     WHERE d.id = $1
       AND d.company_id = $2
       AND d.deleted_at IS NULL
     GROUP BY d.id, m.id, m.full_name, m.designation
     ${lock}
     LIMIT 1`,
    [departmentId, companyId],
  );
  return rows[0] || null;
}

export async function findDepartmentsByCompany(companyId, {
  search = '',
  status = 'all',
  sortBy = 'name',
  sortOrder = 'asc',
  limit = 20,
  offset = 0,
} = {}) {
  const params = [companyId];
  const conditions = ['d.company_id = $1', 'd.deleted_at IS NULL'];

  if (status !== 'all') {
    params.push(status);
    conditions.push(`d.status = $${params.length}`);
  }
  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(d.name ILIKE ${p} OR d.code ILIKE ${p} OR d.location ILIKE ${p} OR d.description ILIKE ${p})`,
    );
  }

  const where = conditions.join(' AND ');
  const count = await query(
    `SELECT COUNT(*)::int AS total FROM departments d WHERE ${where}`,
    params,
  );

  const sortColumns = {
    name: 'LOWER(d.name)',
    code: 'LOWER(COALESCE(d.code, \'\'))',
    status: 'd.status',
    createdAt: 'd.created_at',
    headcount: 'COUNT(e.id) FILTER (WHERE e.deleted_at IS NULL AND e.status = \'active\')',
  };
  const sort = sortColumns[sortBy] || sortColumns.name;
  const direction = sortOrder === 'desc' ? 'DESC' : 'ASC';
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT d.*,
            m.id AS manager_id,
            m.full_name AS manager_name,
            m.designation AS manager_designation,
            COUNT(e.id) FILTER (
              WHERE e.deleted_at IS NULL AND e.status = 'active'
            )::int AS active_headcount
     FROM departments d
     LEFT JOIN employees m
       ON m.id = d.manager_employee_id
      AND m.company_id = d.company_id
      AND m.deleted_at IS NULL
     LEFT JOIN employees e
       ON e.department_id = d.id
      AND e.company_id = d.company_id
     WHERE ${where}
     GROUP BY d.id, m.id, m.full_name, m.designation
     ORDER BY ${sort} ${direction}, d.id ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows, total: count.rows[0].total };
}

export async function findDepartmentActiveDuplicate(companyId, field, value, excludeId = null, client = null) {
  const db = runner(client);
  const params = [companyId, value];
  let sql;
  if (field === 'name') {
    sql = `LOWER(d.name) = LOWER($2)`;
  } else {
    sql = `UPPER(d.code) = UPPER($2)`;
  }
  if (excludeId) {
    params.push(excludeId);
    sql += ` AND d.id <> $${params.length}`;
  }
  const { rows } = await db.query(
    `SELECT d.id FROM departments d
     WHERE d.company_id = $1
       AND d.deleted_at IS NULL
       AND ${sql}
     LIMIT 1`,
    params,
  );
  return rows[0] || null;
}

export async function findActiveDepartmentForEmployee(companyId, departmentId, client = null, { forUpdate = false } = {}) {
  const db = runner(client);
  const lock = forUpdate ? 'FOR UPDATE' : '';
  const { rows } = await db.query(
    `SELECT * FROM departments
     WHERE id = $1
       AND company_id = $2
       AND deleted_at IS NULL
       AND status = 'active'
     ${lock}`,
    [departmentId, companyId],
  );
  return rows[0] || null;
}

export async function findDepartmentRoster(companyId, departmentId, limit = 100) {
  const { rows } = await query(
    `SELECT e.id,
            e.company_id,
            e.department_id,
            e.employee_code,
            e.full_name,
            e.email,
            e.phone,
            e.designation,
            e.employment_type,
            e.hire_date,
            e.location,
            e.status,
            e.created_at,
            e.updated_at
     FROM employees e
     WHERE e.company_id = $1
       AND e.department_id = $2
       AND e.deleted_at IS NULL
     ORDER BY e.full_name ASC, e.id ASC
     LIMIT $3`,
    [companyId, departmentId, limit],
  );
  return rows;
}

export async function insertDepartment(client, {
  companyId,
  name,
  code,
  description,
  location,
  status,
}) {
  const { rows } = await client.query(
    `INSERT INTO departments (
       company_id, name, code, description, location, manager_employee_id, status
     ) VALUES ($1,$2,$3,$4,$5,NULL,$6)
     RETURNING *`,
    [companyId, name, code, description, location, status],
  );
  return rows[0];
}

export async function updateDepartment(client, companyId, departmentId, {
  name,
  code,
  description,
  location,
  managerEmployeeId,
  status,
}) {
  const { rows } = await client.query(
    `UPDATE departments
     SET name = $1,
         code = $2,
         description = $3,
         location = $4,
         manager_employee_id = $5,
         status = $6,
         updated_at = NOW()
     WHERE id = $7
       AND company_id = $8
       AND deleted_at IS NULL
     RETURNING *`,
    [name, code, description, location, managerEmployeeId, status, departmentId, companyId],
  );
  return rows[0] || null;
}

export async function archiveDepartment(client, companyId, departmentId) {
  const { rows } = await client.query(
    `UPDATE departments
     SET deleted_at = NOW(),
         status = 'inactive',
         updated_at = NOW()
     WHERE id = $1
       AND company_id = $2
       AND deleted_at IS NULL
     RETURNING *`,
    [departmentId, companyId],
  );
  return rows[0] || null;
}
