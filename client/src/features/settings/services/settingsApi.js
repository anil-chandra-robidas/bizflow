import apiClient from '../../../services/apiClient.js';

export async function fetchCompanySettingsRequest() {
  const { data } = await apiClient.get('/settings/company');
  return data.data;
}

export async function updateCompanySettingsRequest(payload) {
  const { data } = await apiClient.put('/settings/company', payload);
  return data.data;
}

export async function fetchProfileSettingsRequest() {
  const { data } = await apiClient.get('/settings/profile');
  return data.data;
}

export async function updateProfileSettingsRequest(payload) {
  const { data } = await apiClient.put('/settings/profile', payload);
  return data.data;
}

export async function changePasswordRequest(payload) {
  const { data } = await apiClient.post('/settings/security/password', payload);
  return data.data;
}
