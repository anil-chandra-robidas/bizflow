import {
  archiveEmployeeService,
  createEmployee,
  getEmployeeDetails,
  listEmployees,
  restoreEmployeeService,
  updateEmployeeService,
  updateEmployeeStatusService,
} from '../services/employee.service.js';

function canReadSalary(req) {
  return req.auth.permissionSet?.has('employees:salary:read') === true;
}

export async function fetchEmployees(req, res, next) {
  try {
    const data = await listEmployees(req.companyId, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function fetchEmployee(req, res, next) {
  try {
    const employee = await getEmployeeDetails(req.companyId, Number(req.params.id), {
      includeSalary: canReadSalary(req),
    });
    res.status(200).json({ success: true, data: { employee } });
  } catch (error) {
    next(error);
  }
}

export async function createEmployeeHandler(req, res, next) {
  try {
    const employee = await createEmployee(
      req.companyId,
      req.auth.userId,
      req.body,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
      {
        canUpdateSalary: req.auth.permissionSet?.has('employees:update') === true,
        includeSalary: canReadSalary(req),
      },
    );
    res.status(201).json({
      success: true,
      message: 'Employee created successfully.',
      data: { employee },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateEmployeeHandler(req, res, next) {
  try {
    const employee = await updateEmployeeService(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      req.body,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
      {
        canUpdateSalary: req.auth.permissionSet?.has('employees:update') === true,
        includeSalary: canReadSalary(req),
      },
    );
    res.status(200).json({
      success: true,
      message: 'Employee updated successfully.',
      data: { employee },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateEmployeeStatusHandler(req, res, next) {
  try {
    const employee = await updateEmployeeStatusService(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      req.body.status,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
      { includeSalary: canReadSalary(req) },
    );
    res.status(200).json({
      success: true,
      message: 'Employee status updated successfully.',
      data: { employee },
    });
  } catch (error) {
    next(error);
  }
}

export async function restoreEmployeeHandler(req, res, next) {
  try {
    const employee = await restoreEmployeeService(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      req.body.status || 'active',
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
      { includeSalary: canReadSalary(req) },
    );
    res.status(200).json({
      success: true,
      message: 'Employee restored successfully.',
      data: { employee },
    });
  } catch (error) {
    next(error);
  }
}

export async function archiveEmployeeHandler(req, res, next) {
  try {
    const employee = await archiveEmployeeService(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
      { includeSalary: canReadSalary(req) },
    );
    res.status(200).json({
      success: true,
      message: 'Employee archived successfully.',
      data: { employee },
    });
  } catch (error) {
    next(error);
  }
}
