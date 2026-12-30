import apiClient from '../../../services/apiClient.js';

function cleanProductParams(params = {}) {
  const clean = {};
  if (params.search) clean.search = params.search;
  if (params.categoryId) clean.categoryId = params.categoryId;
  if (params.status && params.status !== 'all') clean.status = params.status;
  if (params.stockStatus && params.stockStatus !== 'all') clean.stockStatus = params.stockStatus;
  if (params.sortBy) clean.sortBy = params.sortBy;
  if (params.sortOrder) clean.sortOrder = params.sortOrder;
  if (params.page) clean.page = params.page;
  if (params.limit) clean.limit = params.limit;
  return clean;
}

export async function fetchProductsRequest(params = {}) {
  const { data } = await apiClient.get('/products', { params: cleanProductParams(params) });
  return data.data;
}

export async function exportProductsCsvRequest(params = {}) {
  const response = await apiClient.get('/products/export', {
    params: cleanProductParams(params),
    responseType: 'blob',
  });
  return response.data;
}

export async function fetchProductByIdRequest(id) {
  const { data } = await apiClient.get(`/products/${id}`);
  return data.data;
}

export async function createProductRequest(payload) {
  const { data } = await apiClient.post('/products', payload);
  return data.data.product;
}

export async function updateProductRequest(id, payload) {
  const { data } = await apiClient.put(`/products/${id}`, payload);
  return data.data.product;
}

export async function deleteProductRequest(id) {
  const { data } = await apiClient.delete(`/products/${id}`);
  return data.data.product;
}
