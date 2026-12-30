import { query } from '../config/db.js';

function runner(client) {
  return client || { query };
}

export async function findEmployeeById(companyId, employeeId, client = null, { forUpdate = false } = {}) {
  const db = runner(client);
  const lock = forUpdate ? 'FOR UPDATE OF e' : '';
  const { rows } = await db.query(
    `SELECT e.*,
            d.name AS department_name,
            d.code AS department_code,
            d.status AS department_status,
            u.full_name AS login_full_name,
            u.email AS login_email,
            u.status AS login_status
     FROM employees e
     LEFT JOIN departments d
       ON d.id = e.department_id
      AND d.company_id = e.company_id
     LEFT JOIN users u
       ON u.id = e.user_id
      AND u.deleted_at IS NULL
     WHERE e.id = $1
       AND e.company_id = $2
       AND e.deleted_at IS NULL
     ${lock}
     LIMIT 1`,
    [employeeId, companyId],
  );
  return rows[0] || null;
}

export async function findEmployeesByCompany(companyId, {
  search = '',
  departmentId = null,
  status = 'all',
  employmentType = 'all',
  sortBy = 'fullName',
  sortOrder = 'asc',
  limit = 20,
  offset = 0,
} = {}) {
  const params = [companyId];
  const conditions = ['e.company_id = $1', 'e.deleted_at IS NULL'];
  if (departmentId) {
    params.push(departmentId);
    conditions.push(`e.department_id = $${params.length}`);
  }
  if (status !== 'all') {
    params.push(status);
    conditions.push(`e.status = $${params.length}`);
  }
  if (employmentType !== 'all') {
    params.push(employmentType);
    conditions.push(`e.employment_type = $${params.length}`);
  }
  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(e.full_name ILIKE ${p} OR e.employee_code ILIKE ${p} OR e.email ILIKE ${p} OR e.phone ILIKE ${p} OR e.designation ILIKE ${p})`,
    );
  }

  const where = conditions.join(' AND ');
  const count = await query(
    `SELECT COUNT(*)::int AS total FROM employees e WHERE ${where}`,
    params,
  );
  const sortColumns = {
    employeeCode: 'UPPER(e.employee_code)',
    fullName: 'LOWER(e.full_name)',
    department: 'LOWER(COALESCE(d.name, \'\'))',
    designation: 'LOWER(e.designation)',
    hireDate: 'e.hire_date',
    status: 'e.status',
    createdAt: 'e.created_at',
  };
  const sort = sortColumns[sortBy] || sortColumns.fullName;
  const direction = sortOrder === 'desc' ? 'DESC' : 'ASC';
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT e.*,
            d.name AS department_name,
            d.code AS department_code
     FROM employees e
     LEFT JOIN departments d
       ON d.id = e.department_id
      AND d.company_id = e.company_id
     WHERE ${where}
     ORDER BY ${sort} ${direction}, e.id ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows, total: count.rows[0].total };
}

export async function findEmployeeActiveDuplicate(companyId, field, value, excludeId = null, client = null) {
  const db = runner(client);
  const params = [companyId, value];
  let condition;
  if (field === 'email') {
    condition = `LOWER(e.email) = LOWER($2)`;
  } else if (field === 'employeeCode') {
    condition = `UPPER(e.employee_code) = UPPER($2)`;
  } else {
    condition = `e.user_id = $2::bigint`;
  }
  if (excludeId) {
    params.push(excludeId);
    condition += ` AND e.id <> $${params.length}`;
  }
  const { rows } = await db.query(
    `SELECT e.id
     FROM employees e
     WHERE e.company_id = $1
       AND e.deleted_at IS NULL
       AND ${condition}
     LIMIT 1`,
    params,
  );
  return rows[0] || null;
}

export async function findActiveLinkedUser(companyId, userId, client = null) {
  const db = runner(client);
  const { rows } = await db.query(
    `SELECT u.id,
            u.full_name,
            u.email,
            u.status,
            cm.status AS membership_status,
            cm.company_id,
            c.is_active AS company_is_active,
            c.deleted_at AS company_deleted_at
     FROM users u
     JOIN company_memberships cm
       ON cm.user_id = u.id
      AND cm.company_id = $2
     JOIN companies c
       ON c.id = cm.company_id
     WHERE u.id = $1
       AND u.deleted_at IS NULL
     LIMIT 1`,
    [userId, companyId],
  );
  return rows[0] || null;
}

export async function generateEmployeeCode(client, companyId) {
  await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId]);
  const { rows } = await client.query(
    `SELECT employee_code
     FROM employees
     WHERE company_id = $1
       AND deleted_at IS NULL
       AND employee_code ~ '^EMP-[0-9]{4}$'`,
    [companyId],
  );
  const used = new Set(
    rows
      .map((row) => Number(String(row.employee_code).slice(4)))
      .filter((number) => Number.isInteger(number)),
  );
  for (let number = 1; number <= 9999; number += 1) {
    if (!used.has(number)) {
      return `EMP-${String(number).padStart(4, '0')}`;
    }
  }
  return null;
}

export async function insertEmployee(client, payload) {
  const { rows } = await client.query(
    `INSERT INTO employees (
       company_id, department_id, user_id, employee_code, full_name, email,
       phone, designation, employment_type, salary, hire_date, location, status
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING *`,
    [
      payload.companyId,
      payload.departmentId,
      payload.userId,
      payload.employeeCode,
      payload.fullName,
      payload.email,
      payload.phone,
      payload.designation,
      payload.employmentType,
      payload.salary,
      payload.hireDate,
      payload.location,
      payload.status,
    ],
  );
  return rows[0];
}

export async function updateEmployee(client, companyId, employeeId, payload) {
  const { rows } = await client.query(
    `UPDATE employees
     SET department_id = $1,
         user_id = $2,
         full_name = $3,
         email = $4,
         phone = $5,
         designation = $6,
         employment_type = $7,
         salary = $8,
         hire_date = $9,
         location = $10,
         status = $11,
         updated_at = NOW()
     WHERE id = $12
       AND company_id = $13
       AND deleted_at IS NULL
     RETURNING *`,
    [
      payload.departmentId,
      payload.userId,
      payload.fullName,
      payload.email,
      payload.phone,
      payload.designation,
      payload.employmentType,
      payload.salary,
      payload.hireDate,
      payload.location,
      payload.status,
      employeeId,
      companyId,
    ],
  );
  return rows[0] || null;
}

export async function updateEmployeeStatus(client, companyId, employeeId, status) {
  const { rows } = await client.query(
    `UPDATE employees
     SET status = $1,
         updated_at = NOW()
     WHERE id = $2
       AND company_id = $3
       AND deleted_at IS NULL
     RETURNING *`,
    [status, employeeId, companyId],
  );
  return rows[0] || null;
}

export async function restoreEmployee(client, companyId, employeeId, status) {
  const { rows } = await client.query(
    `UPDATE employees
     SET status = $1,
         updated_at = NOW()
     WHERE id = $2
       AND company_id = $3
       AND deleted_at IS NULL
     RETURNING *`,
    [status, employeeId, companyId],
  );
  return rows[0] || null;
}

export async function archiveEmployee(client, companyId, employeeId, status) {
  const { rows } = await client.query(
    `UPDATE employees
     SET deleted_at = NOW(),
         status = $1,
         updated_at = NOW()
     WHERE id = $2
       AND company_id = $3
       AND deleted_at IS NULL
     RETURNING *`,
    [status, employeeId, companyId],
  );
  return rows[0] || null;
}
