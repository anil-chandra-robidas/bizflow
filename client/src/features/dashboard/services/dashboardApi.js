import apiClient from '../../../services/apiClient.js';

function buildRangeParams({ range = '6m', startDate = '', endDate = '' } = {}) {
  const params = { range };
  if (range === 'custom' && startDate && endDate) {
    params.startDate = startDate;
    params.endDate = endDate;
  }
  return params;
}

export async function fetchDashboardSummaryRequest(filters = {}) {
  const { data } = await apiClient.get('/dashboard/summary', {
    params: buildRangeParams(filters),
  });
  return data.data;
}

export async function fetchSalesAnalyticsRequest(filters = {}) {
  const { data } = await apiClient.get('/dashboard/sales-analytics', {
    params: buildRangeParams(filters),
  });
  return data.data;
}

export async function fetchRecentActivitiesRequest(limit = 10) {
  const { data } = await apiClient.get('/dashboard/recent-activities', {
    params: { limit },
  });
  return data.data;
}

export async function fetchNotificationsRequest() {
  const { data } = await apiClient.get('/dashboard/notifications');
  return data.data;
}

export async function searchWorkspaceRequest(query) {
  const { data } = await apiClient.get('/dashboard/search', {
    params: { q: query },
  });
  return data.data;
}
