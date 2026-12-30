import apiClient from '../../../services/apiClient.js';
import { clearIdempotencyKey, ensureIdempotencyKey } from '../../purchases/utils/idempotency.js';

const saleCreateState = {};
const salePaymentStates = new Map();

export async function fetchSalesOverviewRequest() {
  const { data } = await apiClient.get('/sales/overview');
  return data.data;
}

export async function fetchSalesRequest(params = {}) {
  const clean = {};
  if (params.search) clean.search = params.search;
  if (params.customerId) clean.customerId = params.customerId;
  if (params.paymentStatus && params.paymentStatus !== 'all') clean.paymentStatus = params.paymentStatus;
  if (params.orderStatus && params.orderStatus !== 'all') clean.orderStatus = params.orderStatus;
  if (params.sortBy) clean.sortBy = params.sortBy;
  if (params.sortOrder) clean.sortOrder = params.sortOrder;
  if (params.page) clean.page = params.page;
  if (params.limit) clean.limit = params.limit;
  const { data } = await apiClient.get('/sales', { params: clean });
  return data.data;
}

export async function fetchSaleByIdRequest(id) {
  const { data } = await apiClient.get(`/sales/${id}`);
  return data.data;
}

export async function createSaleRequest(payload) {
  const idempotencyKey = ensureIdempotencyKey(saleCreateState, payload);
  const { data } = await apiClient.post('/sales', payload, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return data.data;
}

export async function updateSaleStatusRequest(id, orderStatus) {
  const { data } = await apiClient.patch(`/sales/${id}/status`, { orderStatus });
  return data.data.sale;
}

export async function recordSalePaymentRequest(id, payload) {
  const state = salePaymentStates.get(id) || {};
  const idempotencyKey = ensureIdempotencyKey(state, payload);
  salePaymentStates.set(id, state);
  const { data } = await apiClient.post(`/sales/${id}/payments`, payload, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return data.data;
}

export function clearSaleIdempotencyKeys(id = null) {
  clearIdempotencyKey(saleCreateState);
  if (id) {
    const state = salePaymentStates.get(id);
    if (state) clearIdempotencyKey(state);
  } else {
    salePaymentStates.clear();
  }
}

export async function fetchSaleInvoiceRequest(id) {
  const { data } = await apiClient.get(`/sales/${id}/invoice`);
  return data.data;
}
