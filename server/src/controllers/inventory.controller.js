import {
  createStockAdjustment,
  getInventoryOverview,
  getInventoryReconciliation,
  listInventoryTransactions,
} from '../services/inventory.service.js';

export async function fetchInventoryOverview(req, res, next) {
  try {
    const data = await getInventoryOverview(req.companyId, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function fetchInventoryTransactions(req, res, next) {
  try {
    const data = await listInventoryTransactions(req.companyId, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createStockAdjustmentHandler(req, res, next) {
  try {
    const data = await createStockAdjustment(req.companyId, req.auth.userId, req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({
      success: true,
      message: 'Stock adjustment recorded successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function fetchInventoryReconciliation(req, res, next) {
  try {
    const data = await getInventoryReconciliation(req.companyId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
