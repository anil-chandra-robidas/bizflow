import {
  createSale,
  getSaleDetails,
  getSalesOverview,
  listSales,
  recordSalePayment,
  updateSaleStatus,
} from '../services/sale.service.js';
import { AppError } from '../utils/AppError.js';

export async function fetchSales(req, res, next) {
  try {
    const data = await listSales(req.companyId, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function fetchSalesOverview(req, res, next) {
  try {
    const data = await getSalesOverview(req.companyId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function fetchSaleById(req, res, next) {
  try {
    const data = await getSaleDetails(req.companyId, Number(req.params.id));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createSaleHandler(req, res, next) {
  try {
    const result = await createSale(req.companyId, req.auth.userId, req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      idempotencyKey: req.get('idempotency-key'),
    });
    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
}

export async function updateSaleStatusHandler(req, res, next) {
  try {
    if (
      req.body.orderStatus === 'cancelled'
      && !req.auth.permissionSet?.has('sales:delete')
    ) {
      throw new AppError('You do not have permission to cancel sales.', 403);
    }
    const sale = await updateSaleStatus(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      req.body.orderStatus,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(200).json({ success: true, data: { sale } });
  } catch (error) {
    next(error);
  }
}

export async function recordSalePaymentHandler(req, res, next) {
  try {
    const result = await recordSalePayment(
      req.companyId,
      req.auth.userId,
      Number(req.params.id),
      req.body,
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
        idempotencyKey: req.get('idempotency-key'),
      },
    );
    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
}
