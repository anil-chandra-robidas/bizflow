import { withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import {
  archiveDepartment,
  findDepartmentActiveDuplicate,
  findDepartmentById,
  findDepartmentRoster,
  findDepartmentsByCompany,
  insertDepartment,
  updateDepartment,
} from '../repositories/department.repository.js';
import { findEmployeeById } from '../repositories/employee.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/pagination.js';

function normalizeOptional(value, maxLength) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

export function mapDepartmentDto(row) {
  return {
    id: Number(row.id),
    companyId: Number(row.company_id),
    name: row.name,
    code: row.code || null,
    description: row.description || null,
    location: row.location || null,
    managerEmployeeId: row.manager_employee_id ? Number(row.manager_employee_id) : null,
    manager: row.manager_id ? {
      id: Number(row.manager_id),
      fullName: row.manager_name,
      designation: row.manager_designation,
    } : null,
    activeHeadcount: row.active_headcount === undefined
      ? undefined
      : Number(row.active_headcount || 0),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listDepartments(companyId, queryParams = {}) {
  const { page, limit, offset } = parsePaginationParams(queryParams, {
    defaultLimit: 20,
    maxLimit: 200,
  });
  const { rows, total } = await findDepartmentsByCompany(companyId, {
    search: queryParams.search || '',
    status: queryParams.status || 'all',
    sortBy: queryParams.sortBy || 'name',
    sortOrder: queryParams.sortOrder || 'asc',
    limit,
    offset,
  });
  return {
    departments: rows.map(mapDepartmentDto),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getDepartmentDetails(companyId, departmentId) {
  const department = await findDepartmentById(companyId, departmentId);
  if (!department) throw new AppError('Department not found.', 404);
  const roster = await findDepartmentRoster(companyId, departmentId);
  return {
    department: mapDepartmentDto(department),
    roster: roster.map((row) => ({
      id: Number(row.id),
      employeeCode: row.employee_code,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      designation: row.designation,
      employmentType: row.employment_type,
      hireDate: row.hire_date,
      location: row.location,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
  };
}

export async function createDepartment(companyId, userId, payload, auditMeta = {}) {
  const normalized = {
    name: String(payload.name || '').trim(),
    code: payload.code ? String(payload.code).trim().toUpperCase() : null,
    description: normalizeOptional(payload.description, 2000),
    location: normalizeOptional(payload.location, 150),
    status: payload.status || 'active',
  };

  return withTransaction(async (client) => {
    await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId]);

    if (await findDepartmentActiveDuplicate(companyId, 'name', normalized.name, null, client)) {
      throw new AppError('An active department with this name already exists.', 409);
    }
    if (normalized.code && await findDepartmentActiveDuplicate(companyId, 'code', normalized.code, null, client)) {
      throw new AppError('An active department with this code already exists.', 409);
    }

    const department = await insertDepartment(client, {
      companyId,
      ...normalized,
    });
    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'department.created',
      entityType: 'department',
      entityId: department.id,
      description: `Created department ${department.name}`,
      newValues: {
        name: department.name,
        code: department.code,
        status: department.status,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return mapDepartmentDto(department);
  });
}

export async function updateDepartmentService(companyId, userId, departmentId, payload, auditMeta = {}) {
  const normalized = {
    name: String(payload.name || '').trim(),
    code: payload.code ? String(payload.code).trim().toUpperCase() : null,
    description: normalizeOptional(payload.description, 2000),
    location: normalizeOptional(payload.location, 150),
    managerEmployeeId: payload.managerEmployeeId ?? null,
    status: payload.status,
  };

  return withTransaction(async (client) => {
    const existing = await findDepartmentById(companyId, departmentId, client, { forUpdate: true });
    if (!existing) throw new AppError('Department not found.', 404);

    if (await findDepartmentActiveDuplicate(companyId, 'name', normalized.name, departmentId, client)) {
      throw new AppError('An active department with this name already exists.', 409);
    }
    if (normalized.code && await findDepartmentActiveDuplicate(companyId, 'code', normalized.code, departmentId, client)) {
      throw new AppError('An active department with this code already exists.', 409);
    }

    let managerEmployeeId = null;
    if (normalized.managerEmployeeId) {
      const manager = await findEmployeeById(
        companyId,
        normalized.managerEmployeeId,
        client,
        { forUpdate: true },
      );
      if (!manager) throw new AppError('Manager employee not found.', 404);
      if (
        Number(manager.department_id) !== Number(departmentId)
        || manager.status !== 'active'
        || manager.deleted_at
      ) {
        throw new AppError('Department manager must be an active employee in this department.', 409);
      }
      managerEmployeeId = Number(manager.id);
    }

    const department = await updateDepartment(client, companyId, departmentId, {
      ...normalized,
      managerEmployeeId,
    });
    if (!department) throw new AppError('Department not found.', 404);

    await insertActivityLog(client, {
      companyId,
      userId,
      action: normalized.managerEmployeeId !== existing.manager_employee_id
        ? 'department.manager_changed'
        : 'department.updated',
      entityType: 'department',
      entityId: department.id,
      description: `Updated department ${department.name}`,
      oldValues: {
        name: existing.name,
        code: existing.code,
        status: existing.status,
        managerEmployeeId: existing.manager_employee_id,
      },
      newValues: {
        name: department.name,
        code: department.code,
        status: department.status,
        managerEmployeeId: managerEmployeeId,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return mapDepartmentDto(department);
  });
}

export async function archiveDepartmentService(companyId, userId, departmentId, auditMeta = {}) {
  return withTransaction(async (client) => {
    const existing = await findDepartmentById(companyId, departmentId, client, { forUpdate: true });
    if (!existing) throw new AppError('Department not found.', 404);

    const assigned = await client.query(
      `SELECT 1
       FROM employees
       WHERE company_id = $1
         AND department_id = $2
         AND deleted_at IS NULL
       LIMIT 1`,
      [companyId, departmentId],
    );
    if (assigned.rows.length) {
      throw new AppError('Department cannot be archived while employees remain assigned.', 409);
    }

    const department = await archiveDepartment(client, companyId, departmentId);
    if (!department) throw new AppError('Department not found.', 404);

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'department.archived',
      entityType: 'department',
      entityId: department.id,
      description: `Archived department ${department.name}`,
      oldValues: {
        status: existing.status,
        deletedAt: null,
      },
      newValues: {
        status: 'inactive',
        deletedAt: department.deleted_at,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return { id: Number(department.id) };
  });
}
