import apiClient from '../../../services/apiClient.js';

export async function fetchEmployeesRequest(params = {}) {
  const { data } = await apiClient.get('/employees', { params });
  return data.data;
}

export async function fetchEmployeeRequest(id) {
  const { data } = await apiClient.get(`/employees/${id}`);
  return data.data.employee;
}

export async function createEmployeeRequest(payload) {
  const { data } = await apiClient.post('/employees', payload);
  return data.data.employee;
}

export async function updateEmployeeRequest(id, payload) {
  const { data } = await apiClient.put(`/employees/${id}`, payload);
  return data.data.employee;
}

export async function updateEmployeeStatusRequest(id, status) {
  const { data } = await apiClient.patch(`/employees/${id}/status`, { status });
  return data.data.employee;
}

export async function restoreEmployeeRequest(id, status = 'active') {
  const { data } = await apiClient.post(`/employees/${id}/restore`, { status });
  return data.data.employee;
}

export async function archiveEmployeeRequest(id) {
  const { data } = await apiClient.delete(`/employees/${id}`);
  return data.data.employee;
}
