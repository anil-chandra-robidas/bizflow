import apiClient from '../../../services/apiClient.js';

export async function fetchCategoriesRequest(params = {}) {
  const cleanParams = {};
  if (params.search) cleanParams.search = params.search;
  if (params.status && params.status !== 'all') cleanParams.status = params.status;
  if (params.sortBy) cleanParams.sortBy = params.sortBy;
  if (params.sortOrder) cleanParams.sortOrder = params.sortOrder;
  if (params.page) cleanParams.page = params.page;
  if (params.limit) cleanParams.limit = params.limit;

  const { data } = await apiClient.get('/categories', { params: cleanParams });
  return data.data;
}

export async function fetchCategoryByIdRequest(id) {
  const { data } = await apiClient.get(`/categories/${id}`);
  return data.data.category;
}

export async function createCategoryRequest(payload) {
  const { data } = await apiClient.post('/categories', payload);
  return data.data.category;
}

export async function updateCategoryRequest(id, payload) {
  const { data } = await apiClient.put(`/categories/${id}`, payload);
  return data.data.category;
}

export async function deleteCategoryRequest(id) {
  const { data } = await apiClient.delete(`/categories/${id}`);
  return data.data.category;
}
