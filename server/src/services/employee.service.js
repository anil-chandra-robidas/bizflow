import { withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import {
  archiveEmployee,
  findActiveLinkedUser,
  findEmployeeActiveDuplicate,
  findEmployeeById,
  findEmployeesByCompany,
  generateEmployeeCode,
  insertEmployee,
  restoreEmployee,
  updateEmployee,
  updateEmployeeStatus,
} from '../repositories/employee.repository.js';
import { findActiveDepartmentForEmployee } from '../repositories/department.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/pagination.js';

function normalizeOptional(value, maxLength) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

function roundMoney(value) {
  return Number((Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100).toFixed(2));
}

export function mapEmployeeDto(row, includeSalary = false) {
  const dto = {
    id: Number(row.id),
    companyId: Number(row.company_id),
    departmentId: row.department_id ? Number(row.department_id) : null,
    departmentName: row.department_name || null,
    departmentCode: row.department_code || null,
    userId: row.user_id ? Number(row.user_id) : null,
    employeeCode: row.employee_code,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || null,
    designation: row.designation,
    employmentType: row.employment_type,
    hireDate: row.hire_date,
    location: row.location || null,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (includeSalary) dto.salary = roundMoney(row.salary);
  return dto;
}

async function validateDepartment(client, companyId, departmentId) {
  const department = await findActiveDepartmentForEmployee(
    companyId,
    departmentId,
    client,
    { forUpdate: true },
  );
  if (!department) {
    throw new AppError('Department not found or inactive.', 404);
  }
  return department;
}

async function validateUserLink(client, companyId, userId) {
  if (!userId) return null;
  const user = await findActiveLinkedUser(companyId, userId, client);
  if (
    !user
    || user.status !== 'active'
    || user.membership_status !== 'active'
    || !user.company_is_active
    || user.company_deleted_at
  ) {
    throw new AppError('Login user not found or not active in this company.', 404);
  }
  return user;
}

async function assertNoDuplicateUserLink(client, companyId, userId, excludeEmployeeId = null) {
  if (!userId) return;
  const duplicate = await findEmployeeActiveDuplicate(
    companyId,
    'userId',
    userId,
    excludeEmployeeId,
    client,
  );
  if (duplicate) {
    throw new AppError('This login user is already linked to an active employee.', 409);
  }
}

async function assertNotCurrentManagerForProtectedChange(
  client,
  companyId,
  employee,
  nextDepartmentId,
  nextStatus,
) {
  const departmentChanges =
    Number(employee.department_id) !== Number(nextDepartmentId);
  const statusRequiresActiveManager =
    nextStatus !== 'active';

  if (!departmentChanges && !statusRequiresActiveManager) return;

  const { rows } = await client.query(
    `SELECT 1
     FROM departments
     WHERE company_id = $1
       AND id = $2
       AND manager_employee_id = $3
     LIMIT 1`,
    [companyId, employee.department_id, employee.id],
  );
  if (rows.length) {
    throw new AppError(
      'Reassign the department manager or clear the department manager before moving or deactivating this employee.',
      409,
    );
  }
}

export async function listEmployees(companyId, queryParams = {}) {
  const { page, limit, offset } = parsePaginationParams(queryParams, {
    defaultLimit: 20,
    maxLimit: 200,
  });
  const { rows, total } = await findEmployeesByCompany(companyId, {
    search: queryParams.search || '',
    departmentId: queryParams.departmentId || null,
    status: queryParams.status || 'all',
    employmentType: queryParams.employmentType || 'all',
    sortBy: queryParams.sortBy || 'fullName',
    sortOrder: queryParams.sortOrder || 'asc',
    limit,
    offset,
  });
  return {
    employees: rows.map((row) => mapEmployeeDto(row, false)),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getEmployeeDetails(
  companyId,
  employeeId,
  { includeSalary = false } = {},
) {
  const employee = await findEmployeeById(companyId, employeeId);
  if (!employee) throw new AppError('Employee not found.', 404);
  return mapEmployeeDto(employee, includeSalary);
}

export async function createEmployee(
  companyId,
  userId,
  payload,
  auditMeta = {},
  { canUpdateSalary = false, includeSalary = false } = {},
) {
  if (payload.salary !== undefined && payload.salary !== null && payload.salary !== '' && !canUpdateSalary) {
    throw new AppError('You do not have permission to set employee salary.', 403);
  }
  const salary = roundMoney(payload.salary || 0);

  const normalized = {
    departmentId: Number(payload.departmentId),
    userId: payload.userId ? Number(payload.userId) : null,
    fullName: String(payload.fullName || '').trim(),
    email: String(payload.email || '').trim().toLowerCase(),
    phone: normalizeOptional(payload.phone, 50),
    designation: String(payload.designation || '').trim(),
    employmentType: payload.employmentType,
    salary,
    hireDate: payload.hireDate,
    location: normalizeOptional(payload.location, 150),
    status: payload.status || 'active',
  };

  return withTransaction(async (client) => {
    await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId]);
    await validateDepartment(client, companyId, normalized.departmentId);
    await validateUserLink(client, companyId, normalized.userId);
    await assertNoDuplicateUserLink(client, companyId, normalized.userId);

    if (await findEmployeeActiveDuplicate(companyId, 'email', normalized.email, null, client)) {
      throw new AppError('An active employee with this email already exists.', 409);
    }

    const employeeCode = await generateEmployeeCode(client, companyId);
    if (!employeeCode) {
      throw new AppError('Employee code sequence is exhausted at EMP-9999.', 409);
    }
    if (await findEmployeeActiveDuplicate(companyId, 'employeeCode', employeeCode, null, client)) {
      throw new AppError('Employee code conflict.', 409);
    }

    const employee = await insertEmployee(client, {
      companyId,
      employeeCode,
      ...normalized,
    });
    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'employee.created',
      entityType: 'employee',
      entityId: employee.id,
      description: `Created employee ${employee.full_name}`,
      newValues: {
        employeeCode: employee.employee_code,
        departmentId: employee.department_id,
        status: employee.status,
        employmentType: employee.employment_type,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    if (normalized.salary !== 0) {
      await insertActivityLog(client, {
        companyId,
        userId,
        action: 'employee.compensation_updated',
        entityType: 'employee',
        entityId: employee.id,
        description: `Set compensation for employee ${employee.full_name}`,
        newValues: { salaryChanged: true },
        ipAddress: auditMeta.ipAddress,
        userAgent: auditMeta.userAgent,
      });
    }
    return mapEmployeeDto(employee, includeSalary);
  });
}

export async function updateEmployeeService(
  companyId,
  userId,
  employeeId,
  payload,
  auditMeta = {},
  { canUpdateSalary = false, includeSalary = false } = {},
) {
  if (payload.salary !== undefined && payload.salary !== null && payload.salary !== '' && !canUpdateSalary) {
    throw new AppError('You do not have permission to change employee salary.', 403);
  }
  const normalized = {
    departmentId: Number(payload.departmentId),
    userId: payload.userId ? Number(payload.userId) : null,
    fullName: String(payload.fullName || '').trim(),
    email: String(payload.email || '').trim().toLowerCase(),
    phone: normalizeOptional(payload.phone, 50),
    designation: String(payload.designation || '').trim(),
    employmentType: payload.employmentType,
    salary: roundMoney(payload.salary || 0),
    hireDate: payload.hireDate,
    location: normalizeOptional(payload.location, 150),
    status: payload.status || 'active',
  };

  return withTransaction(async (client) => {
    const existing = await findEmployeeById(companyId, employeeId, client, { forUpdate: true });
    if (!existing) throw new AppError('Employee not found.', 404);
    if (existing.status === 'terminated') {
      throw new AppError('Terminated employees require the restore endpoint.', 409);
    }
    if (payload.salary === undefined || payload.salary === null || payload.salary === '') {
      normalized.salary = roundMoney(existing.salary);
    }

    await validateDepartment(client, companyId, normalized.departmentId);
    await validateUserLink(client, companyId, normalized.userId);
    await assertNoDuplicateUserLink(client, companyId, normalized.userId, employeeId);

    if (await findEmployeeActiveDuplicate(companyId, 'email', normalized.email, employeeId, client)) {
      throw new AppError('An active employee with this email already exists.', 409);
    }

    await assertNotCurrentManagerForProtectedChange(
      client,
      companyId,
      existing,
      normalized.departmentId,
      normalized.status,
    );

    const employee = await updateEmployee(client, companyId, employeeId, normalized);
    if (!employee) throw new AppError('Employee not found.', 404);

    await insertActivityLog(client, {
      companyId,
      userId,
      action: existing.status !== normalized.status
        ? 'employee.status_changed'
        : 'employee.updated',
      entityType: 'employee',
      entityId: employee.id,
      description: `Updated employee ${employee.full_name}`,
      oldValues: {
        departmentId: existing.department_id,
        status: existing.status,
        fullName: existing.full_name,
        email: existing.email,
      },
      newValues: {
        departmentId: employee.department_id,
        status: employee.status,
        fullName: employee.full_name,
        email: employee.email,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    if (roundMoney(existing.salary) !== normalized.salary) {
      await insertActivityLog(client, {
        companyId,
        userId,
        action: 'employee.compensation_updated',
        entityType: 'employee',
        entityId: employee.id,
        description: `Changed compensation for employee ${employee.full_name}`,
        newValues: { salaryChanged: true },
        ipAddress: auditMeta.ipAddress,
        userAgent: auditMeta.userAgent,
      });
    }
    return mapEmployeeDto(employee, includeSalary);
  });
}

export async function updateEmployeeStatusService(
  companyId,
  userId,
  employeeId,
  status,
  auditMeta = {},
  { includeSalary = false } = {},
) {
  return withTransaction(async (client) => {
    const existing = await findEmployeeById(companyId, employeeId, client, { forUpdate: true });
    if (!existing) throw new AppError('Employee not found.', 404);
    if (existing.status === 'terminated') {
      throw new AppError('Terminated employees require the restore endpoint.', 409);
    }
    if (status === 'terminated' || status !== 'active') {
      await assertNotCurrentManagerForProtectedChange(
        client,
        companyId,
        existing,
        existing.department_id,
        status,
      );
    }

    const employee = await updateEmployeeStatus(client, companyId, employeeId, status);
    if (!employee) throw new AppError('Employee not found.', 404);
    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'employee.status_changed',
      entityType: 'employee',
      entityId: employee.id,
      description: `Changed employee ${employee.full_name} status to ${status}`,
      oldValues: { status: existing.status },
      newValues: { status },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return mapEmployeeDto(employee, includeSalary);
  });
}

export async function restoreEmployeeService(
  companyId,
  userId,
  employeeId,
  status,
  auditMeta = {},
  { includeSalary = false } = {},
) {
  return withTransaction(async (client) => {
    const existing = await findEmployeeById(companyId, employeeId, client, { forUpdate: true });
    if (!existing) throw new AppError('Employee not found.', 404);
    if (existing.status !== 'terminated') {
      throw new AppError('Only terminated employees can be restored.', 409);
    }

    const department = await findActiveDepartmentForEmployee(
      companyId,
      existing.department_id,
      client,
      { forUpdate: true },
    );
    if (!department) {
      throw new AppError('Restored employee department is missing or inactive.', 409);
    }

    const employee = await restoreEmployee(client, companyId, employeeId, status);
    if (!employee) throw new AppError('Employee not found.', 404);
    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'employee.restored',
      entityType: 'employee',
      entityId: employee.id,
      description: `Restored employee ${employee.full_name} to ${status}`,
      oldValues: { status: 'terminated' },
      newValues: { status },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return mapEmployeeDto(employee, includeSalary);
  });
}

export async function archiveEmployeeService(
  companyId,
  userId,
  employeeId,
  auditMeta = {},
  { includeSalary = false } = {},
) {
  return withTransaction(async (client) => {
    const existing = await findEmployeeById(companyId, employeeId, client, { forUpdate: true });
    if (!existing) throw new AppError('Employee not found.', 404);

    const { rows } = await client.query(
      `SELECT 1
       FROM departments
       WHERE company_id = $1
         AND id = $2
         AND manager_employee_id = $3
       LIMIT 1`,
      [companyId, existing.department_id, existing.id],
    );
    if (rows.length) {
      throw new AppError(
        'Reassign the department manager or clear the department manager before archiving this employee.',
        409,
      );
    }

    const archiveStatus = existing.status === 'terminated' ? 'terminated' : 'inactive';
    const employee = await archiveEmployee(client, companyId, employeeId, archiveStatus);
    if (!employee) throw new AppError('Employee not found.', 404);
    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'employee.archived',
      entityType: 'employee',
      entityId: employee.id,
      description: `Archived employee ${employee.full_name}`,
      oldValues: {
        status: existing.status,
        deletedAt: null,
      },
      newValues: {
        status: archiveStatus,
        deletedAt: employee.deleted_at,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return mapEmployeeDto(employee, includeSalary);
  });
}
