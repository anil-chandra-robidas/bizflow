import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { extractApiErrorMessage } from '../../auth/services/authApi.js';
import {
  forceSessionCleared,
  logoutThunk,
  switchCompanyThunk,
} from '../../auth/store/authSlice.js';
import {
  fetchDashboardSummaryRequest,
  fetchNotificationsRequest,
  fetchRecentActivitiesRequest,
  fetchSalesAnalyticsRequest,
  searchWorkspaceRequest,
} from '../services/dashboardApi.js';

const initialState = {
  filters: {
    range: '6m',
    startDate: '',
    endDate: '',
  },
  summary: null,
  analytics: null,
  activities: [],
  notifications: {
    unreadCount: 0,
    items: [],
  },
  search: {
    query: '',
    products: [],
    customers: [],
    sales: [],
    loading: false,
    error: null,
  },
  loadingSummary: false,
  loadingAnalytics: false,
  loadingActivities: false,
  loadingNotifications: false,
  error: null,
  lastUpdatedAt: null,
};

export const fetchDashboardDataThunk = createAsyncThunk(
  'dashboard/fetchAll',
  async (filters, { getState, rejectWithValue }) => {
    const activeFilters = filters || getState().dashboard.filters;
    try {
      const [summary, analytics, activityPayload] = await Promise.all([
        fetchDashboardSummaryRequest(activeFilters),
        fetchSalesAnalyticsRequest(activeFilters),
        fetchRecentActivitiesRequest(10),
      ]);

      return {
        filters: activeFilters,
        summary,
        analytics,
        activities: activityPayload?.activities || [],
      };
    } catch (error) {
      return rejectWithValue(
        extractApiErrorMessage(error, 'Failed to load dashboard analytics.'),
      );
    }
  },
);

export const fetchNotificationsThunk = createAsyncThunk(
  'dashboard/fetchNotifications',
  async (_, { rejectWithValue }) => {
    try {
      return await fetchNotificationsRequest();
    } catch (error) {
      return rejectWithValue(
        extractApiErrorMessage(error, 'Failed to load workspace notifications.'),
      );
    }
  },
);

export const searchWorkspaceThunk = createAsyncThunk(
  'dashboard/searchWorkspace',
  async (query, { rejectWithValue }) => {
    const term = String(query || '').trim();
    if (term.length < 2) {
      return { query: term, products: [], customers: [], sales: [] };
    }
    try {
      return await searchWorkspaceRequest(term);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Workspace search failed.'));
    }
  },
);

const dashboardSlice = createSlice({
  name: 'dashboard',
  initialState,
  reducers: {
    setDashboardFilters(state, action) {
      state.filters = {
        ...state.filters,
        ...action.payload,
      };
    },
    clearSearchResults(state) {
      state.search = {
        query: '',
        products: [],
        customers: [],
        sales: [],
        loading: false,
        error: null,
      };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDashboardDataThunk.pending, (state) => {
        state.loadingSummary = true;
        state.loadingAnalytics = true;
        state.loadingActivities = true;
        state.error = null;
      })
      .addCase(fetchDashboardDataThunk.fulfilled, (state, action) => {
        state.loadingSummary = false;
        state.loadingAnalytics = false;
        state.loadingActivities = false;
        state.error = null;
        state.filters = action.payload.filters;
        state.summary = action.payload.summary;
        state.analytics = action.payload.analytics;
        state.activities = action.payload.activities;
        state.lastUpdatedAt = new Date().toISOString();
      })
      .addCase(fetchDashboardDataThunk.rejected, (state, action) => {
        state.loadingSummary = false;
        state.loadingAnalytics = false;
        state.loadingActivities = false;
        state.error = action.payload || 'Unable to load dashboard data.';
      })
      .addCase(fetchNotificationsThunk.pending, (state) => {
        state.loadingNotifications = true;
      })
      .addCase(fetchNotificationsThunk.fulfilled, (state, action) => {
        state.loadingNotifications = false;
        state.notifications = {
          unreadCount: Number(action.payload?.unreadCount || 0),
          items: action.payload?.notifications || [],
        };
      })
      .addCase(fetchNotificationsThunk.rejected, (state) => {
        state.loadingNotifications = false;
      })
      .addCase(searchWorkspaceThunk.pending, (state) => {
        state.search.loading = true;
        state.search.error = null;
      })
      .addCase(searchWorkspaceThunk.fulfilled, (state, action) => {
        state.search.loading = false;
        state.search.query = action.payload?.query || '';
        state.search.products = action.payload?.products || [];
        state.search.customers = action.payload?.customers || [];
        state.search.sales = action.payload?.sales || [];
      })
      .addCase(searchWorkspaceThunk.rejected, (state, action) => {
        state.search.loading = false;
        state.search.error = action.payload || 'Search failed.';
      })
      .addCase(switchCompanyThunk.fulfilled, () => initialState)
      .addCase(logoutThunk.fulfilled, () => initialState)
      .addCase(forceSessionCleared, () => initialState);
  },
});

export const { setDashboardFilters, clearSearchResults } = dashboardSlice.actions;

export const selectDashboardState = (state) => state.dashboard;

export default dashboardSlice.reducer;
