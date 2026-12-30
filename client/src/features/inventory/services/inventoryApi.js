import apiClient from '../../../services/apiClient.js';

export async function fetchInventoryOverviewRequest(params = {}) {
  const clean = {};
  if (params.search) clean.search = params.search;
  if (params.categoryId) clean.categoryId = params.categoryId;
  if (params.lowStock !== undefined && params.lowStock !== '') clean.lowStock = params.lowStock;
  if (params.stockStatus && params.stockStatus !== 'all') clean.stockStatus = params.stockStatus;
  if (params.sortBy) clean.sortBy = params.sortBy;
  if (params.sortOrder) clean.sortOrder = params.sortOrder;
  if (params.page) clean.page = params.page;
  if (params.limit) clean.limit = params.limit;

  const { data } = await apiClient.get('/inventory', { params: clean });
  return data.data;
}

export async function fetchInventoryTransactionsRequest(params = {}) {
  const clean = {};
  if (params.productId) clean.productId = params.productId;
  if (params.search) clean.search = params.search;
  if (params.transactionType && params.transactionType !== 'all') {
    clean.transactionType = params.transactionType;
  }
  if (params.startDate) clean.startDate = params.startDate;
  if (params.endDate) clean.endDate = params.endDate;
  if (params.page) clean.page = params.page;
  if (params.limit) clean.limit = params.limit;

  const { data } = await apiClient.get('/inventory/transactions', { params: clean });
  return data.data;
}

export async function createStockAdjustmentRequest(payload) {
  const { data } = await apiClient.post('/inventory/adjustments', payload);
  return data.data;
}

export async function fetchInventoryReconciliationRequest() {
  const { data } = await apiClient.get('/inventory/reconciliation');
  return data.data;
}
