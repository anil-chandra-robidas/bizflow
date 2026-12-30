import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { extractApiErrorMessage } from '../../auth/services/authApi.js';
import {
  forceSessionCleared,
  logoutThunk,
  switchCompanyThunk,
} from '../../auth/store/authSlice.js';
import {
  createStockAdjustmentRequest,
  fetchInventoryOverviewRequest,
  fetchInventoryTransactionsRequest,
} from '../services/inventoryApi.js';

const initialState = {
  summary: null,
  stockItems: [],
  stockPagination: { page: 1, limit: 15, total: 0, totalPages: 1 },
  transactions: [],
  transactionPagination: { page: 1, limit: 15, total: 0, totalPages: 1 },
  lowStockItems: [],
  lowStockPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  loadingOverview: false,
  loadingTransactions: false,
  loadingLowStock: false,
  adjusting: false,
  error: null,
};

export const fetchInventoryOverviewThunk = createAsyncThunk(
  'inventory/fetchOverview',
  async (params = {}, { rejectWithValue }) => {
    try {
      return await fetchInventoryOverviewRequest(params);
    } catch (error) {
      return rejectWithValue(
        extractApiErrorMessage(error, 'Failed to load inventory overview.'),
      );
    }
  },
);

export const fetchInventoryTransactionsThunk = createAsyncThunk(
  'inventory/fetchTransactions',
  async (params = {}, { rejectWithValue }) => {
    try {
      return await fetchInventoryTransactionsRequest(params);
    } catch (error) {
      return rejectWithValue(
        extractApiErrorMessage(error, 'Failed to load inventory transactions.'),
      );
    }
  },
);

export const fetchLowStockAlertsThunk = createAsyncThunk(
  'inventory/fetchLowStock',
  async (params = {}, { rejectWithValue }) => {
    try {
      return await fetchInventoryOverviewRequest({
        ...params,
        lowStock: 'true',
      });
    } catch (error) {
      return rejectWithValue(
        extractApiErrorMessage(error, 'Failed to load low stock alerts.'),
      );
    }
  },
);

export const createStockAdjustmentThunk = createAsyncThunk(
  'inventory/createAdjustment',
  async (payload, { rejectWithValue }) => {
    try {
      return await createStockAdjustmentRequest(payload);
    } catch (error) {
      return rejectWithValue(
        extractApiErrorMessage(error, 'Failed to record stock adjustment.'),
      );
    }
  },
);

const inventorySlice = createSlice({
  name: 'inventory',
  initialState,
  reducers: {
    clearInventoryError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchInventoryOverviewThunk.pending, (state) => {
        state.loadingOverview = true;
        state.error = null;
      })
      .addCase(fetchInventoryOverviewThunk.fulfilled, (state, action) => {
        state.loadingOverview = false;
        state.summary = action.payload.summary || null;
        state.stockItems = action.payload.items || [];
        state.stockPagination = action.payload.pagination || initialState.stockPagination;
      })
      .addCase(fetchInventoryOverviewThunk.rejected, (state, action) => {
        state.loadingOverview = false;
        state.error = action.payload || 'Failed to load inventory overview.';
      })
      .addCase(fetchInventoryTransactionsThunk.pending, (state) => {
        state.loadingTransactions = true;
        state.error = null;
      })
      .addCase(fetchInventoryTransactionsThunk.fulfilled, (state, action) => {
        state.loadingTransactions = false;
        state.transactions = action.payload.transactions || [];
        state.transactionPagination =
          action.payload.pagination || initialState.transactionPagination;
      })
      .addCase(fetchInventoryTransactionsThunk.rejected, (state, action) => {
        state.loadingTransactions = false;
        state.error = action.payload || 'Failed to load inventory transactions.';
      })
      .addCase(fetchLowStockAlertsThunk.pending, (state) => {
        state.loadingLowStock = true;
        state.error = null;
      })
      .addCase(fetchLowStockAlertsThunk.fulfilled, (state, action) => {
        state.loadingLowStock = false;
        state.summary = action.payload.summary || state.summary;
        state.lowStockItems = action.payload.items || [];
        state.lowStockPagination =
          action.payload.pagination || initialState.lowStockPagination;
      })
      .addCase(fetchLowStockAlertsThunk.rejected, (state, action) => {
        state.loadingLowStock = false;
        state.error = action.payload || 'Failed to load low stock alerts.';
      })
      .addCase(createStockAdjustmentThunk.pending, (state) => {
        state.adjusting = true;
      })
      .addCase(createStockAdjustmentThunk.fulfilled, (state) => {
        state.adjusting = false;
      })
      .addCase(createStockAdjustmentThunk.rejected, (state) => {
        state.adjusting = false;
      })
      .addCase(switchCompanyThunk.fulfilled, () => initialState)
      .addCase(logoutThunk.fulfilled, () => initialState)
      .addCase(forceSessionCleared, () => initialState);
  },
});

export const { clearInventoryError } = inventorySlice.actions;
export const selectInventoryState = (state) => state.inventory;
export default inventorySlice.reducer;
