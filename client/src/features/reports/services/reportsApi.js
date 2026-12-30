import apiClient from '../../../services/apiClient.js';

const REPORT_PATHS = {
  sales: '/reports/sales',
  purchases: '/reports/purchases',
  inventory: '/reports/inventory',
  customers: '/reports/customers',
  finance: '/reports/finance',
};

export async function fetchReportsOverviewRequest(params = {}) {
  const { data } = await apiClient.get('/reports/overview', { params });
  return data.data;
}

export async function fetchReportFiltersRequest() {
  const { data } = await apiClient.get('/reports/filters');
  return data.data;
}

export async function fetchReportRequest(type, params = {}) {
  const path = REPORT_PATHS[type];
  if (!path) throw new Error('Unsupported report type.');
  const { data } = await apiClient.get(path, { params });
  return data.data;
}

export async function downloadReportRequest(type, params = {}) {
  const path = REPORT_PATHS[type];
  if (!path) throw new Error('Unsupported report type.');
  return apiClient.get(`${path}/export`, { params, responseType: 'blob' });
}
