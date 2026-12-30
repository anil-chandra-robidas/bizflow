import apiClient from '../../../services/apiClient.js';
import { clearIdempotencyKey, ensureIdempotencyKey } from '../../purchases/utils/idempotency.js';

const incomeCreateState = {};
const expenseCreateState = {};

export async function fetchFinanceOverviewRequest() {
  const { data } = await apiClient.get('/finance/overview');
  return data.data;
}

export async function fetchIncomeRequest(params = {}) {
  const { data } = await apiClient.get('/finance/income', { params });
  return data.data;
}

export async function fetchIncomeByIdRequest(id) {
  const { data } = await apiClient.get(`/finance/income/${id}`);
  return data.data;
}

export async function createIncomeRequest(payload) {
  const idempotencyKey = ensureIdempotencyKey(incomeCreateState, payload);
  const { data } = await apiClient.post('/finance/income', payload, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return data.data;
}

export async function fetchExpensesRequest(params = {}) {
  const { data } = await apiClient.get('/finance/expenses', { params });
  return data.data;
}

export async function fetchExpenseByIdRequest(id) {
  const { data } = await apiClient.get(`/finance/expenses/${id}`);
  return data.data;
}

export async function createExpenseRequest(payload) {
  const idempotencyKey = ensureIdempotencyKey(expenseCreateState, payload);
  const { data } = await apiClient.post('/finance/expenses', payload, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return data.data;
}

export function clearFinanceIdempotencyKeys(type = null) {
  if (type === 'income') clearIdempotencyKey(incomeCreateState);
  else if (type === 'expense') clearIdempotencyKey(expenseCreateState);
  else {
    clearIdempotencyKey(incomeCreateState);
    clearIdempotencyKey(expenseCreateState);
  }
}
