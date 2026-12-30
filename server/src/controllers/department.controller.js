import {
  archiveDepartmentService,
  createDepartment,
  getDepartmentDetails,
  listDepartments,
  updateDepartmentService,
} from '../services/department.service.js';

export async function fetchDepartments(req, res, next) {
  try {
    const data = await listDepartments(req.companyId, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function fetchDepartment(req, res, next) {
  try {
    const data = await getDepartmentDetails(req.companyId, Number(req.params.id));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createDepartmentHandler(req, res, next) {
  try {
    const department = await createDepartment(req.companyId, req.auth.userId, req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({
      success: true,
      message: 'Department created successfully.',
      data: { department },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateDepartmentHandler(req, res, next) {
  try {
    const department = await updateDepartmentService(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      req.body,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({
      success: true,
      message: 'Department updated successfully.',
      data: { department },
    });
  } catch (error) {
    next(error);
  }
}

export async function archiveDepartmentHandler(req, res, next) {
  try {
    const data = await archiveDepartmentService(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({
      success: true,
      message: 'Department archived successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}
