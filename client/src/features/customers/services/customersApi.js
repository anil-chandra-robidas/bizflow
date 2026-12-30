import apiClient from '../../../services/apiClient.js';

function cleanParams(params = {}) {
  const clean = {};
  if (params.search) clean.search = params.search;
  if (params.status && params.status !== 'all') clean.status = params.status;
  if (params.sortBy) clean.sortBy = params.sortBy;
  if (params.sortOrder) clean.sortOrder = params.sortOrder;
  if (params.page) clean.page = params.page;
  if (params.limit) clean.limit = params.limit;
  return clean;
}

export async function fetchCustomersRequest(params = {}) {
  const { data } = await apiClient.get('/customers', { params: cleanParams(params) });
  return data.data;
}

export async function fetchCustomerByIdRequest(id) {
  const { data } = await apiClient.get(`/customers/${id}`);
  return data.data;
}

export async function createCustomerRequest(payload) {
  const { data } = await apiClient.post('/customers', payload);
  return data.data.customer;
}

export async function updateCustomerRequest(id, payload) {
  const { data } = await apiClient.put(`/customers/${id}`, payload);
  return data.data.customer;
}

export async function deleteCustomerRequest(id) {
  const { data } = await apiClient.delete(`/customers/${id}`);
  return data.data.customer;
}
