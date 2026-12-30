import {
  createManualExpense,
  createManualIncome,
  getExpense,
  getFinanceOverview,
  getIncome,
  listExpenses,
  listIncome,
} from '../services/finance.service.js';

export async function fetchFinanceOverview(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getFinanceOverview(req.companyId) });
  } catch (error) {
    next(error);
  }
}

export async function fetchIncome(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await listIncome(req.companyId, req.query) });
  } catch (error) {
    next(error);
  }
}

export async function fetchIncomeById(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getIncome(req.companyId, Number(req.params.id)) });
  } catch (error) {
    next(error);
  }
}

export async function createIncome(req, res, next) {
  try {
    const result = await createManualIncome(req.companyId, req.auth.userId, req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      idempotencyKey: req.get('idempotency-key'),
    });
    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
}

export async function fetchExpenses(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await listExpenses(req.companyId, req.query) });
  } catch (error) {
    next(error);
  }
}

export async function fetchExpenseById(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getExpense(req.companyId, Number(req.params.id)) });
  } catch (error) {
    next(error);
  }
}

export async function createExpense(req, res, next) {
  try {
    const result = await createManualExpense(req.companyId, req.auth.userId, req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      idempotencyKey: req.get('idempotency-key'),
    });
    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
}
