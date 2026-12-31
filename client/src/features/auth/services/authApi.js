import apiClient from '../../../services/apiClient.js';
import { parseLoginResponse } from './loginResponse.js';

export function extractApiErrorMessage(error, fallbackMessage = 'An unexpected error occurred.') {
  const data = error?.response?.data;
  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    return data.errors[0]?.message || data.message || fallbackMessage;
  }
  return data?.message || error?.message || fallbackMessage;
}

export async function loginRequest({ email, password }) {
  const response = await apiClient.post('/auth/login', { email, password });
  return parseLoginResponse(response?.data);
}

export async function selectCompanyRequest({ selectionToken, companyId }) {
  const { data } = await apiClient.post('/auth/select-company', {
    selectionToken,
    companyId,
  });
  return data.data;
}

export async function switchCompanyRequest({ companyId }) {
  const { data } = await apiClient.post('/auth/switch-company', { companyId });
  return data.data;
}

export async function fetchMeRequest() {
  const { data } = await apiClient.get('/auth/me');
  return data.data;
}

export async function logoutRequest() {
  const { data } = await apiClient.post('/auth/logout');
  return data;
}

export async function forgotPasswordRequest({ email }) {
  const { data } = await apiClient.post('/auth/forgot-password', { email });
  return data;
}

export async function resetPasswordRequest({ token, password, confirmPassword }) {
  const { data } = await apiClient.post('/auth/reset-password', {
    token,
    password,
    confirmPassword,
  });
  return data;
}
