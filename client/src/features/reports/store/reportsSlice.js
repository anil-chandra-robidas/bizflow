import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import {
  fetchReportFiltersRequest,
  fetchReportsOverviewRequest,
  fetchReportRequest,
} from '../services/reportsApi.js';
import { extractApiErrorMessage } from '../../auth/services/authApi.js';
import {
  forceSessionCleared,
  loginThunk,
  logoutThunk,
  selectCompanyThunk,
  switchCompanyThunk,
} from '../../auth/store/authSlice.js';

const initialState = {
  overview: null,
  filters: null,
  filtersError: null,
  reports: {},
  loadingOverview: false,
  loadingFilters: false,
  loadingReports: {},
  reportRequestIds: {},
  errors: {},
  overviewError: null,
  overviewRequestId: null,
  filtersRequestId: null,
};

export const fetchReportsOverviewThunk = createAsyncThunk(
  'reports/overview',
  async (params, { rejectWithValue }) => {
    try {
      return await fetchReportsOverviewRequest(params);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to load report overview.'));
    }
  },
);

export const fetchReportFiltersThunk = createAsyncThunk(
  'reports/filters',
  async (_, { rejectWithValue }) => {
    try {
      return await fetchReportFiltersRequest();
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to load report filters.'));
    }
  },
);

export const fetchReportThunk = createAsyncThunk(
  'reports/fetch',
  async ({ type, params }, { rejectWithValue }) => {
    try {
      return { type, data: await fetchReportRequest(type, params) };
    } catch (error) {
      return rejectWithValue({
        type,
        message: extractApiErrorMessage(error, 'Failed to load report.'),
      });
    }
  },
);

const reportsSlice = createSlice({
  name: 'reports',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchReportsOverviewThunk.pending, (state, action) => {
        state.loadingOverview = true;
        state.overviewError = null;
        state.overviewRequestId = action.meta.requestId;
      })
      .addCase(fetchReportsOverviewThunk.fulfilled, (state, action) => {
        if (state.overviewRequestId !== action.meta.requestId) return;
        state.loadingOverview = false;
        state.overview = action.payload;
        state.overviewRequestId = null;
      })
      .addCase(fetchReportsOverviewThunk.rejected, (state, action) => {
        if (state.overviewRequestId !== action.meta.requestId) return;
        state.loadingOverview = false;
        state.overviewError = action.payload;
        state.overviewRequestId = null;
      })
      .addCase(fetchReportFiltersThunk.pending, (state, action) => {
        state.loadingFilters = true;
        state.filtersError = null;
        state.filtersRequestId = action.meta.requestId;
      })
      .addCase(fetchReportFiltersThunk.fulfilled, (state, action) => {
        if (state.filtersRequestId !== action.meta.requestId) return;
        state.loadingFilters = false;
        state.filters = action.payload;
        state.filtersRequestId = null;
      })
      .addCase(fetchReportFiltersThunk.rejected, (state, action) => {
        if (state.filtersRequestId !== action.meta.requestId) return;
        state.loadingFilters = false;
        state.filtersError = 'Failed to load report filters.';
        state.filtersRequestId = null;
      })
      .addCase(fetchReportThunk.pending, (state, action) => {
        const type = action.meta.arg.type;
        state.loadingReports[type] = true;
        state.errors[type] = null;
        state.reportRequestIds[type] = action.meta.requestId;
      })
      .addCase(fetchReportThunk.fulfilled, (state, action) => {
        const type = action.payload.type;
        if (state.reportRequestIds[type] !== action.meta.requestId) return;
        state.loadingReports[type] = false;
        state.reports[type] = action.payload.data;
        delete state.reportRequestIds[type];
      })
      .addCase(fetchReportThunk.rejected, (state, action) => {
        const type = action.payload?.type || action.meta.arg.type;
        if (state.reportRequestIds[type] !== action.meta.requestId) return;
        state.loadingReports[type] = false;
        state.errors[type] = action.payload?.message || 'Failed to load report.';
        delete state.reportRequestIds[type];
      })
      .addMatcher(
        (action) =>
          forceSessionCleared.match(action) ||
          loginThunk.fulfilled.match(action) ||
          logoutThunk.fulfilled.match(action) ||
          selectCompanyThunk.pending.match(action) ||
          switchCompanyThunk.pending.match(action) ||
          switchCompanyThunk.fulfilled.match(action),
        () => initialState,
      );
  },
});

export const selectReportsState = (state) => state.reports;
export default reportsSlice.reducer;
