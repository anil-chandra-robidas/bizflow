import crypto from 'node:crypto';
import { query, withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import {
  findFinancialWriteEvent,
  insertFinancialWriteEvent,
} from '../repositories/financial.repository.js';
import {
  findExpenseById,
  findExpensesByCompany,
  findFinanceOverview,
  findIncomeById,
  findIncomeByCompany,
  insertExpense,
  insertIncome,
} from '../repositories/finance.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/pagination.js';

function roundMoney(value) {
  return Number((Math.round((Number(value) + Number.EPSILON) * 100) / 100).toFixed(2));
}

function normalizeCategory(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function mapIncome(row) {
  return {
    id: Number(row.id),
    companyId: Number(row.company_id),
    incomeNumber: row.income_number,
    category: row.category,
    title: row.title,
    sourceName: row.source_name || null,
    sourceType: row.source_type || 'manual',
    saleId: row.sale_id ? Number(row.sale_id) : null,
    paymentId: row.payment_id ? Number(row.payment_id) : null,
    amount: roundMoney(row.amount),
    incomeDate: row.income_date,
    paymentMethod: row.payment_method,
    referenceNumber: row.reference_number || null,
    status: row.status,
    notes: row.notes || null,
    recordedBy: row.recorded_by ? Number(row.recorded_by) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapExpense(row) {
  return {
    id: Number(row.id),
    companyId: Number(row.company_id),
    expenseNumber: row.expense_number,
    category: row.category,
    title: row.title,
    vendorName: row.vendor_name || null,
    sourceType: row.source_type || 'manual',
    supplierId: row.supplier_id ? Number(row.supplier_id) : null,
    paymentId: row.payment_id ? Number(row.payment_id) : null,
    amount: roundMoney(row.amount),
    expenseDate: row.expense_date,
    paymentMethod: row.payment_method,
    referenceNumber: row.reference_number || null,
    status: row.status,
    notes: row.notes || null,
    recordedBy: row.recorded_by ? Number(row.recorded_by) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function generateNumber(client, companyId, prefix, table, column) {
  await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId]);
  const year = new Date().getUTCFullYear();
  const result = await client.query(
    `SELECT COALESCE(MAX(
       CASE WHEN ${column} ~ $2
            THEN NULLIF(SPLIT_PART(${column}, '-', 3), '')::int
       END
     ),0)::int AS max_number
     FROM ${table}
     WHERE company_id=$1 AND ${column} LIKE $3`,
    [companyId, `^${prefix}-[0-9]{4}-[0-9]+$`, `${prefix}-${year}-%`],
  );
  const sequence = Number(result.rows[0].max_number || 0) + 1;
  return `${prefix}-${year}-${String(sequence).padStart(4, '0')}`;
}

function canonicalFinanceHash(operationType, payload) {
  const canonical = JSON.stringify({
    operationType,
    category: normalizeCategory(payload.category),
    title: String(payload.title).trim(),
    amount: roundMoney(payload.amount),
    date: payload.incomeDate || payload.expenseDate,
    paymentMethod: payload.paymentMethod,
    referenceNumber: payload.referenceNumber?.trim() || null,
    status: payload.status,
    sourceName: payload.sourceName?.trim() || null,
    vendorName: payload.vendorName?.trim() || null,
    notes: payload.notes?.trim() || null,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function requireFinanceIdempotencyKey(key) {
  if (!key || !/^[A-Za-z0-9._~-]{1,128}$/.test(key)) {
    throw new AppError('A valid Idempotency-Key header is required.', 400);
  }
  return key;
}

function replayFinanceEvent(event, operationType, requestHash) {
  if (!event) return null;
  if (event.operation_type !== operationType || event.request_hash !== requestHash) {
    throw new AppError('Idempotency-Key was already used with a different operation or payload.', 409);
  }
  return { status: Number(event.response_status), body: event.response_body };
}

export async function getFinanceOverview(companyId) {
  const data = await findFinanceOverview(companyId);
  return {
    incomeMtd: roundMoney(data.summary?.income_mtd),
    expenseMtd: roundMoney(data.summary?.expense_mtd),
    recordedNetMovement: roundMoney(data.summary?.recorded_net_movement),
    recordedNetMovementLabel: 'Recorded net movement',
    salesOutstanding: roundMoney(data.summary?.sales_outstanding),
    purchaseOutstanding: roundMoney(data.summary?.purchase_outstanding),
    monthlyIncome: data.monthlyIncome.map((row) => ({ month: row.month, income: roundMoney(row.income) })),
    monthlyExpenses: data.monthlyExpenses.map((row) => ({ month: row.month, expense: roundMoney(row.expense) })),
    categoryTotals: data.categoryTotals.map((row) => ({
      category: row.category,
      entryType: row.entry_type,
      total: roundMoney(row.total),
    })),
    paymentMethodBreakdown: data.paymentMethodBreakdown.map((row) => ({
      paymentMethod: row.payment_method,
      entryType: row.entry_type,
      total: roundMoney(row.total),
    })),
  };
}

export async function listIncome(companyId, queryParams = {}) {
  const { page, limit, offset } = parsePaginationParams(queryParams, { defaultLimit: 20, maxLimit: 100 });
  const { rows, total } = await findIncomeByCompany(companyId, {
    search: queryParams.search || '',
    category: queryParams.category || '',
    status: queryParams.status || 'all',
    paymentMethod: queryParams.paymentMethod || 'all',
    startDate: queryParams.startDate || null,
    endDate: queryParams.endDate || null,
    sortBy: queryParams.sortBy || 'incomeDate',
    sortOrder: queryParams.sortOrder || 'desc',
    limit,
    offset,
  });
  return { income: rows.map(mapIncome), pagination: buildPaginationMeta(total, page, limit) };
}

export async function getIncome(companyId, incomeId) {
  const row = await findIncomeById(companyId, incomeId);
  if (!row) throw new AppError('Income record not found.', 404);
  return mapIncome(row);
}

export async function listExpenses(companyId, queryParams = {}) {
  const { page, limit, offset } = parsePaginationParams(queryParams, { defaultLimit: 20, maxLimit: 100 });
  const { rows, total } = await findExpensesByCompany(companyId, {
    search: queryParams.search || '',
    category: queryParams.category || '',
    status: queryParams.status || 'all',
    paymentMethod: queryParams.paymentMethod || 'all',
    startDate: queryParams.startDate || null,
    endDate: queryParams.endDate || null,
    sortBy: queryParams.sortBy || 'expenseDate',
    sortOrder: queryParams.sortOrder || 'desc',
    limit,
    offset,
  });
  return { expenses: rows.map(mapExpense), pagination: buildPaginationMeta(total, page, limit) };
}

export async function getExpense(companyId, expenseId) {
  const row = await findExpenseById(companyId, expenseId);
  if (!row) throw new AppError('Expense record not found.', 404);
  return mapExpense(row);
}

export async function createManualIncome(companyId, userId, payload, auditMeta = {}) {
  const idempotencyKey = requireFinanceIdempotencyKey(auditMeta.idempotencyKey);
  const category = normalizeCategory(payload.category);
  if (/^sales revenue$/i.test(category)) {
    throw new AppError('Sales Revenue is reserved for source-managed sales entries.', 409);
  }
  const normalizedPayload = { ...payload, category, incomeDate: payload.incomeDate || new Date().toISOString().slice(0, 10), status: payload.status || 'received' };
  const requestHash = canonicalFinanceHash('manual_income_create', normalizedPayload);
  try {
  return await withTransaction(async (client) => {
    await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId]);
    const event = await findFinancialWriteEvent(client, companyId, userId, idempotencyKey);
    const replay = replayFinanceEvent(event, 'manual_income_create', requestHash);
    if (replay) return replay;

    const incomeNumber = await generateNumber(client, companyId, 'INC', 'income', 'income_number');
    const row = await insertIncome(client, {
      companyId,
      incomeNumber,
      category,
      title: String(payload.title).trim(),
      sourceName: payload.sourceName?.trim() || null,
      amount: roundMoney(payload.amount),
      incomeDate: payload.incomeDate || new Date().toISOString().slice(0, 10),
      paymentMethod: payload.paymentMethod,
      referenceNumber: payload.referenceNumber?.trim() || null,
      status: payload.status || 'received',
      notes: payload.notes?.trim() || null,
      userId,
    });
    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'finance.income_created',
      entityType: 'income',
      entityId: row.id,
      description: `Recorded manual income ${incomeNumber}`,
      newValues: {
        incomeNumber,
        category,
        amount: roundMoney(payload.amount),
        incomeDate: payload.incomeDate || null,
        paymentMethod: payload.paymentMethod,
        status: payload.status || 'received',
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    const data = mapIncome({ ...row, source_type: 'manual' });
    const body = { success: true, message: 'Income recorded successfully.', data };
    await insertFinancialWriteEvent(client, {
      companyId,
      actorUserId: userId,
      operationType: 'manual_income_create',
      idempotencyKey,
      requestHash,
      responseStatus: 201,
      responseBody: body,
      incomeId: row.id,
    });
    return { status: 201, body };
  });
  } catch (error) {
    if (error?.code === '23505') {
      const event = await query(
        `SELECT operation_type, request_hash, response_status, response_body
         FROM financial_write_events
         WHERE company_id = $1 AND actor_user_id = $2 AND idempotency_key = $3
         LIMIT 1`,
        [companyId, userId, idempotencyKey],
      );
      const replay = replayFinanceEvent(event.rows[0], 'manual_income_create', requestHash);
      if (replay) return replay;
    }
    throw error;
  }
}

export async function createManualExpense(companyId, userId, payload, auditMeta = {}) {
  const idempotencyKey = requireFinanceIdempotencyKey(auditMeta.idempotencyKey);
  const category = normalizeCategory(payload.category);
  if (/^inventory purchase$/i.test(category)) {
    throw new AppError('Inventory Purchase is reserved for source-managed purchase entries.', 409);
  }
  const normalizedPayload = { ...payload, category, expenseDate: payload.expenseDate || new Date().toISOString().slice(0, 10), status: payload.status || 'paid' };
  const requestHash = canonicalFinanceHash('manual_expense_create', normalizedPayload);
  try {
  return await withTransaction(async (client) => {
    await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId]);
    const event = await findFinancialWriteEvent(client, companyId, userId, idempotencyKey);
    const replay = replayFinanceEvent(event, 'manual_expense_create', requestHash);
    if (replay) return replay;

    const expenseNumber = await generateNumber(client, companyId, 'EXP', 'expenses', 'expense_number');
    const row = await insertExpense(client, {
      companyId,
      expenseNumber,
      category,
      title: String(payload.title).trim(),
      vendorName: payload.vendorName?.trim() || null,
      amount: roundMoney(payload.amount),
      expenseDate: payload.expenseDate || new Date().toISOString().slice(0, 10),
      paymentMethod: payload.paymentMethod,
      referenceNumber: payload.referenceNumber?.trim() || null,
      status: payload.status || 'paid',
      notes: payload.notes?.trim() || null,
      userId,
    });
    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'finance.expense_created',
      entityType: 'expense',
      entityId: row.id,
      description: `Recorded manual expense ${expenseNumber}`,
      newValues: {
        expenseNumber,
        category,
        amount: roundMoney(payload.amount),
        expenseDate: payload.expenseDate || null,
        paymentMethod: payload.paymentMethod,
        status: payload.status || 'paid',
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    const data = mapExpense({ ...row, source_type: 'manual' });
    const body = { success: true, message: 'Expense recorded successfully.', data };
    await insertFinancialWriteEvent(client, {
      companyId,
      actorUserId: userId,
      operationType: 'manual_expense_create',
      idempotencyKey,
      requestHash,
      responseStatus: 201,
      responseBody: body,
      expenseId: row.id,
    });
    return { status: 201, body };
  });
  } catch (error) {
    if (error?.code === '23505') {
      const event = await query(
        `SELECT operation_type, request_hash, response_status, response_body
         FROM financial_write_events
         WHERE company_id = $1 AND actor_user_id = $2 AND idempotency_key = $3
         LIMIT 1`,
        [companyId, userId, idempotencyKey],
      );
      const replay = replayFinanceEvent(event.rows[0], 'manual_expense_create', requestHash);
      if (replay) return replay;
    }
    throw error;
  }
}
