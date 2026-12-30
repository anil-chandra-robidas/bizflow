import apiClient from '../../../services/apiClient.js';

export async function fetchUsersRequest(params = {}) {
  const { data } = await apiClient.get('/users', { params });
  return data.data;
}

export async function fetchUserRequest(id) {
  const { data } = await apiClient.get(`/users/${id}`);
  return data.data.membership;
}

export async function assignUserRoleRequest(id, roleId) {
  const { data } = await apiClient.patch(`/users/${id}/role`, { roleId });
  return data.data.membership;
}

export async function updateUserStatusRequest(id, status) {
  const { data } = await apiClient.patch(`/users/${id}/status`, { status });
  return data.data.membership;
}

export async function removeUserMembershipRequest(id) {
  const { data } = await apiClient.delete(`/users/${id}`);
  return data.data;
}
