import {
  createCustomer,
  deleteCustomer,
  getCustomerDetails,
  listCustomers,
  updateCustomer,
} from '../services/customer.service.js';

export async function fetchCustomers(req, res, next) {
  try {
    const data = await listCustomers(req.companyId, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function fetchCustomerById(req, res, next) {
  try {
    const data = await getCustomerDetails(req.companyId, Number(req.params.id));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createCustomerHandler(req, res, next) {
  try {
    const customer = await createCustomer(req.companyId, req.auth.userId, req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({
      success: true,
      message: 'Customer created successfully.',
      data: { customer },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCustomerHandler(req, res, next) {
  try {
    const customer = await updateCustomer(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      req.body,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({
      success: true,
      message: 'Customer updated successfully.',
      data: { customer },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteCustomerHandler(req, res, next) {
  try {
    const customer = await deleteCustomer(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({
      success: true,
      message: 'Customer archived successfully.',
      data: { customer },
    });
  } catch (error) {
    next(error);
  }
}
