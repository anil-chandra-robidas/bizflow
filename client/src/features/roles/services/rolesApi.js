import apiClient from '../../../services/apiClient.js';

export async function fetchRolesRequest() {
  const { data } = await apiClient.get('/roles');
  return data.data.roles;
}

export async function fetchRoleRequest(id) {
  const { data } = await apiClient.get(`/roles/${id}`);
  return data.data.role;
}

export async function fetchPermissionsRequest() {
  const { data } = await apiClient.get('/roles/permissions');
  return data.data.permissions;
}

export async function createRoleRequest(payload) {
  const { data } = await apiClient.post('/roles', payload);
  return data.data.role;
}

export async function updateRoleRequest(id, payload) {
  const { data } = await apiClient.patch(`/roles/${id}`, payload);
  return data.data.role;
}

export async function updateRolePermissionsRequest(id, permissionCodes) {
  const { data } = await apiClient.put(`/roles/${id}/permissions`, { permissionCodes });
  return data.data.role;
}

export async function deleteRoleRequest(id) {
  const { data } = await apiClient.delete(`/roles/${id}`);
  return data.data;
}
