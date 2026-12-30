import apiClient from '../../../services/apiClient.js';

export async function fetchDepartmentsRequest(params = {}) {
  const { data } = await apiClient.get('/departments', { params });
  return data.data;
}

export async function fetchDepartmentRequest(id) {
  const { data } = await apiClient.get(`/departments/${id}`);
  return data.data;
}

export async function createDepartmentRequest(payload) {
  const { data } = await apiClient.post('/departments', payload);
  return data.data.department;
}

export async function updateDepartmentRequest(id, payload) {
  const { data } = await apiClient.put(`/departments/${id}`, payload);
  return data.data.department;
}

export async function archiveDepartmentRequest(id) {
  const { data } = await apiClient.delete(`/departments/${id}`);
  return data.data;
}
