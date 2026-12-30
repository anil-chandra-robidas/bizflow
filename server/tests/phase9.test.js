import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { closePool, query } from '../src/config/db.js';

const password = process.env.DEMO_USER_PASSWORD || 'BizFlow@2026';
let server;
let baseUrl;
const cleanup = { companyIds: [], userIds: [] };

async function api(path, { method = 'GET', token, body, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json() };
}

async function provisionCompany(suffix, permissions) {
  const company = (await query(
    `INSERT INTO companies (name, slug, currency_code, is_active)
     VALUES ($1,$2,'USD',TRUE) RETURNING id,name,slug`,
    [`Phase9 ${suffix}`, `phase9-${suffix}`],
  )).rows[0];
  cleanup.companyIds.push(Number(company.id));

  const role = (await query(
    `INSERT INTO roles (company_id,name,slug,is_system)
     VALUES ($1,'Phase9 Role','phase9-role',FALSE) RETURNING id`,
    [company.id],
  )).rows[0];
  await query(
    `INSERT INTO role_permissions (role_id, permission_id)
     SELECT $1,id FROM permissions WHERE code = ANY($2::text[])`,
    [role.id, permissions],
  );

  const email = `phase9.${suffix}@bizflow-test.local`;
  const hash = await bcrypt.hash(password, 10);
  const user = (await query(
    `INSERT INTO users (full_name,email,password_hash,status)
     VALUES ($1,$2,$3,'active') RETURNING id`,
    [`Phase9 ${suffix}`, email, hash],
  )).rows[0];
  cleanup.userIds.push(Number(user.id));
  await query(
    `INSERT INTO company_memberships (user_id,company_id,role_id,status)
     VALUES ($1,$2,$3,'active')`,
    [user.id, company.id, role.id],
  );
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(login.status, 200);
  return { company, user, token: login.body.data.token };
}

describe('BizFlow ERP - Phase 9: HR & Department Management', () => {
  let adminTenant;
  let staffTenant;
  let otherTenant;
  let department;
  let otherDepartment;
  let employee;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    const stamp = Date.now();
    adminTenant = await provisionCompany(`admin-${stamp}`, [
      'departments:read',
      'departments:create',
      'departments:update',
      'departments:delete',
      'employees:read',
      'employees:create',
      'employees:update',
      'employees:delete',
      'employees:salary:read',
    ]);
    staffTenant = await provisionCompany(`staff-${stamp}`, [
      'departments:read',
      'employees:read',
    ]);
    otherTenant = await provisionCompany(`other-${stamp}`, [
      'departments:read',
      'departments:create',
      'departments:update',
      'employees:read',
      'employees:create',
      'employees:update',
    ]);
  });

  after(async () => {
    if (cleanup.companyIds.length) {
      await query(`DELETE FROM activity_logs WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(
        `UPDATE departments
         SET manager_employee_id = NULL
         WHERE company_id = ANY($1::bigint[])`,
        [cleanup.companyIds],
      );
      await query(`DELETE FROM employees WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM departments WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM company_memberships WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM roles WHERE company_id = ANY($1::bigint[])`, [cleanup.companyIds]);
      await query(`DELETE FROM companies WHERE id = ANY($1::bigint[])`, [cleanup.companyIds]);
    }
    if (cleanup.userIds.length) {
      await query(`DELETE FROM company_memberships WHERE user_id = ANY($1::bigint[])`, [cleanup.userIds]);
      await query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [cleanup.userIds]);
    }
    if (server) await new Promise((resolve) => server.close(resolve));
    await closePool();
  });

  it('creates and isolates departments and enforces same-department active managers', async () => {
    assert.equal((await api('/api/departments')).status, 401);
    const override = await api('/api/departments', {
      method: 'POST',
      token: adminTenant.token,
      body: {
        companyId: otherTenant.company.id,
        name: 'Forbidden Override',
        status: 'active',
      },
    });
    assert.equal(override.status, 403);

    const createdDepartment = await api('/api/departments', {
      method: 'POST',
      token: adminTenant.token,
      body: {
        name: 'Operations',
        code: 'OPS',
        description: 'Phase 9 test department',
        location: 'Main Hub',
        status: 'active',
      },
    });
    assert.equal(createdDepartment.status, 201);
    department = createdDepartment.body.data.department;

    const crossTenantDetail = await api(`/api/departments/${department.id}`, {
      token: staffTenant.token,
    });
    assert.equal(crossTenantDetail.status, 404);

    const duplicate = await api('/api/departments', {
      method: 'POST',
      token: adminTenant.token,
      body: { name: 'Operations', code: 'OPS', status: 'active' },
    });
    assert.equal(duplicate.status, 409);
  });

  it('creates employees with mandatory departments and server-generated EMP-NNNN codes', async () => {
    const missingDepartment = await api('/api/employees', {
      method: 'POST',
      token: adminTenant.token,
      body: {
        fullName: 'No Department',
        email: 'nodepartment@phase9.test',
        designation: 'Tester',
        employmentType: 'full_time',
        salary: 50000,
        hireDate: '2026-01-01',
      },
    });
    assert.equal(missingDepartment.status, 400);

    const created = await api('/api/employees', {
      method: 'POST',
      token: adminTenant.token,
      body: {
        departmentId: department.id,
        userId: adminTenant.user.id,
        fullName: 'Phase9 Manager',
        email: 'phase9.manager@phase9.test',
        phone: '555-0101',
        designation: 'Operations Manager',
        employmentType: 'full_time',
        salary: 75000,
        hireDate: '2026-01-15',
        location: 'Main Hub',
        status: 'active',
      },
    });
    assert.equal(created.status, 201);
    employee = created.body.data.employee;
    assert.match(employee.employeeCode, /^EMP-\d{4}$/);
    assert.equal(employee.departmentId, department.id);
    assert.equal(employee.salary, 75000);

    const otherDepartmentResponse = await api('/api/departments', {
      method: 'POST',
      token: otherTenant.token,
      body: {
        name: 'Other Tenant Operations',
        code: 'OTHER-OPS',
        status: 'active',
      },
    });
    assert.equal(otherDepartmentResponse.status, 201);
    otherDepartment = otherDepartmentResponse.body.data.department;

    const updateOnlyCreate = await api('/api/employees', {
      method: 'POST',
      token: otherTenant.token,
      body: {
        departmentId: otherDepartment.id,
        fullName: 'Salary Hidden Employee',
        email: 'salary.hidden@phase9.test',
        designation: 'Tester',
        employmentType: 'full_time',
        salary: 32000,
        hireDate: '2026-01-16',
        status: 'active',
      },
    });
    assert.equal(updateOnlyCreate.status, 201);
    const hiddenEmployee = updateOnlyCreate.body.data.employee;
    assert.equal(Object.hasOwn(hiddenEmployee, 'salary'), false);

    const hiddenProfile = await api(`/api/employees/${hiddenEmployee.id}`, {
      token: otherTenant.token,
    });
    assert.equal(hiddenProfile.status, 200);
    assert.equal(Object.hasOwn(hiddenProfile.body.data.employee, 'salary'), false);

    const hiddenList = await api('/api/employees', { token: otherTenant.token });
    const listedHiddenEmployee = hiddenList.body.data.employees.find(
      (item) => item.id === hiddenEmployee.id,
    );
    assert.ok(listedHiddenEmployee);
    assert.equal(Object.hasOwn(listedHiddenEmployee, 'salary'), false);

    const hiddenUpdate = await api(`/api/employees/${hiddenEmployee.id}`, {
      method: 'PUT',
      token: otherTenant.token,
      body: {
        departmentId: otherDepartment.id,
        fullName: 'Salary Hidden Employee',
        email: 'salary.hidden@phase9.test',
        designation: 'Senior Tester',
        employmentType: 'full_time',
        salary: 33000,
        hireDate: '2026-01-16',
        status: 'active',
      },
    });
    assert.equal(hiddenUpdate.status, 200);
    assert.equal(Object.hasOwn(hiddenUpdate.body.data.employee, 'salary'), false);

    const hiddenStatus = await api(`/api/employees/${hiddenEmployee.id}/status`, {
      method: 'PATCH',
      token: otherTenant.token,
      body: { status: 'on_leave' },
    });
    assert.equal(hiddenStatus.status, 200);
    assert.equal(Object.hasOwn(hiddenStatus.body.data.employee, 'salary'), false);

    const hiddenAudit = await query(
      `SELECT action, old_values, new_values
       FROM activity_logs
       WHERE company_id = $1 AND entity_type = 'employee' AND entity_id = $2
         AND action = 'employee.compensation_updated'`,
      [otherTenant.company.id, hiddenEmployee.id],
    );
    assert.equal(hiddenAudit.rows.length, 2);
    for (const audit of hiddenAudit.rows) {
      assert.deepEqual(audit.new_values, { salaryChanged: true });
      assert.equal(JSON.stringify(audit).includes('32000'), false);
      assert.equal(JSON.stringify(audit).includes('33000'), false);
    }

    const duplicateUser = await api('/api/employees', {
      method: 'POST',
      token: adminTenant.token,
      body: {
        departmentId: department.id,
        userId: adminTenant.user.id,
        fullName: 'Duplicate Link',
        email: 'duplicate.link@phase9.test',
        designation: 'Tester',
        employmentType: 'contract',
        hireDate: '2026-01-16',
        status: 'active',
      },
    });
    assert.equal(duplicateUser.status, 409);

    const crossDepartment = await api('/api/employees', {
      method: 'POST',
      token: adminTenant.token,
      body: {
        departmentId: 999999,
        fullName: 'Cross Department',
        email: 'cross.department@phase9.test',
        designation: 'Tester',
        employmentType: 'contract',
        hireDate: '2026-01-16',
        status: 'active',
      },
    });
    assert.equal(crossDepartment.status, 404);
  });

  it('sets and validates department managers, lifecycle, and restore behavior', async () => {
    const setManager = await api(`/api/departments/${department.id}`, {
      method: 'PUT',
      token: adminTenant.token,
      body: {
        name: 'Operations',
        code: 'OPS',
        description: 'Phase 9 test department',
        location: 'Main Hub',
        managerEmployeeId: employee.id,
        status: 'active',
      },
    });
    assert.equal(setManager.status, 200);
    assert.equal(setManager.body.data.department.managerEmployeeId, employee.id);

    const terminated = await api(`/api/employees/${employee.id}/status`, {
      method: 'PATCH',
      token: adminTenant.token,
      body: { status: 'terminated' },
    });
    assert.equal(terminated.status, 409);

    const clearManager = await api(`/api/departments/${department.id}`, {
      method: 'PUT',
      token: adminTenant.token,
      body: {
        name: 'Operations',
        code: 'OPS',
        description: 'Phase 9 test department',
        location: 'Main Hub',
        managerEmployeeId: null,
        status: 'active',
      },
    });
    assert.equal(clearManager.status, 200);

    const terminate = await api(`/api/employees/${employee.id}/status`, {
      method: 'PATCH',
      token: adminTenant.token,
      body: { status: 'terminated' },
    });
    assert.equal(terminate.status, 200);

    const rewind = await api(`/api/employees/${employee.id}/status`, {
      method: 'PATCH',
      token: adminTenant.token,
      body: { status: 'active' },
    });
    assert.equal(rewind.status, 409);

    const restore = await api(`/api/employees/${employee.id}/restore`, {
      method: 'POST',
      token: adminTenant.token,
      body: {},
    });
    assert.equal(restore.status, 200);
    assert.equal(restore.body.data.employee.status, 'active');
    assert.equal(restore.body.data.employee.employeeCode, employee.employeeCode);

    const secondRestore = await api(`/api/employees/${employee.id}/restore`, {
      method: 'POST',
      token: adminTenant.token,
      body: { status: 'inactive' },
    });
    assert.equal(secondRestore.status, 409);
  });

  it('enforces salary read/update permissions and cross-tenant isolation', async () => {
    const staffListProfile = await api(`/api/employees/${employee.id}`, {
      token: staffTenant.token,
    });
    assert.equal(staffListProfile.status, 404);

    const staffUpdate = await api(`/api/employees/${employee.id}`, {
      method: 'PUT',
      token: staffTenant.token,
      body: {
        departmentId: department.id,
        fullName: 'Unauthorized Update',
        email: 'phase9.manager@phase9.test',
        designation: 'Operations Manager',
        employmentType: 'full_time',
        salary: 1,
        hireDate: '2026-01-15',
        status: 'active',
      },
    });
    assert.equal(staffUpdate.status, 403);

    const profile = await api(`/api/employees/${employee.id}`, {
      token: adminTenant.token,
    });
    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.employee.salary, 75000);

    const authorizedUpdate = await api(`/api/employees/${employee.id}`, {
      method: 'PUT',
      token: adminTenant.token,
      body: {
        departmentId: department.id,
        userId: adminTenant.user.id,
        fullName: 'Phase9 Manager',
        email: 'phase9.manager@phase9.test',
        phone: '555-0101',
        designation: 'Operations Manager',
        employmentType: 'full_time',
        salary: 76000,
        hireDate: '2026-01-15',
        location: 'Main Hub',
        status: 'active',
      },
    });
    assert.equal(authorizedUpdate.status, 200);
    assert.equal(authorizedUpdate.body.data.employee.salary, 76000);

    const compensationAudit = await query(
      `SELECT old_values, new_values
       FROM activity_logs
       WHERE company_id = $1 AND entity_type = 'employee' AND entity_id = $2
         AND action = 'employee.compensation_updated'
       ORDER BY id DESC LIMIT 1`,
      [adminTenant.company.id, employee.id],
    );
    assert.equal(compensationAudit.rows.length, 1);
    assert.deepEqual(compensationAudit.rows[0].new_values, { salaryChanged: true });
    assert.equal(JSON.stringify(compensationAudit.rows[0]).includes('75000'), false);
    assert.equal(JSON.stringify(compensationAudit.rows[0]).includes('76000'), false);

    const crossUser = await api('/api/employees', {
      method: 'POST',
      token: adminTenant.token,
      body: {
        departmentId: department.id,
        userId: otherTenant.user.id,
        fullName: 'Cross User',
        email: 'cross.user@phase9.test',
        designation: 'Tester',
        employmentType: 'contract',
        hireDate: '2026-01-16',
        status: 'active',
      },
    });
    assert.equal(crossUser.status, 404);
  });

  it('archives employees and departments safely and writes audit logs', async () => {
    const employeeArchive = await api(`/api/employees/${employee.id}`, {
      method: 'DELETE',
      token: adminTenant.token,
    });
    assert.equal(employeeArchive.status, 200);

    const departmentArchive = await api(`/api/departments/${department.id}`, {
      method: 'DELETE',
      token: adminTenant.token,
    });
    assert.equal(departmentArchive.status, 200);

    const auditCount = await query(
      `SELECT COUNT(*)::int AS cnt
       FROM activity_logs
       WHERE company_id = $1
         AND entity_type IN ('department','employee')`,
      [adminTenant.company.id],
    );
    assert.ok(auditCount.rows[0].cnt >= 5);
  });
});
