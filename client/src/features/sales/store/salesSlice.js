import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { extractApiErrorMessage } from '../../auth/services/authApi.js';
import {
  forceSessionCleared,
  logoutThunk,
  switchCompanyThunk,
} from '../../auth/store/authSlice.js';
import {
  createSaleRequest,
  fetchSaleByIdRequest,
  fetchSaleInvoiceRequest,
  fetchSalesOverviewRequest,
  fetchSalesRequest,
  clearSaleIdempotencyKeys,
  recordSalePaymentRequest,
  updateSaleStatusRequest,
} from '../services/salesApi.js';

const initialState = {
  items: [],
  overview: null,
  recentSales: [],
  selectedSale: null,
  pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  filters: {
    search: '',
    customerId: '',
    paymentStatus: 'all',
    orderStatus: 'all',
    sortBy: 'saleDate',
    sortOrder: 'desc',
    page: 1,
    limit: 20,
  },
  loadingList: false,
  loadingOverview: false,
  loadingDetail: false,
  saving: false,
  error: null,
};

export const fetchSalesOverviewThunk = createAsyncThunk(
  'sales/fetchOverview',
  async (_, { rejectWithValue }) => {
    try { return await fetchSalesOverviewRequest(); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load sales overview.')); }
  },
);

export const fetchSalesThunk = createAsyncThunk(
  'sales/fetchList',
  async (params, { getState, rejectWithValue }) => {
    try {
      const active = params || getState().sales.filters;
      const data = await fetchSalesRequest(active);
      return { ...data, filters: active };
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to load sales.'));
    }
  },
);

export const fetchSaleDetailThunk = createAsyncThunk(
  'sales/fetchDetail',
  async (id, { rejectWithValue }) => {
    try { return await fetchSaleByIdRequest(id); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load sale.')); }
  },
);

export const fetchSaleInvoiceThunk = createAsyncThunk(
  'sales/fetchInvoice',
  async (id, { rejectWithValue }) => {
    try { return await fetchSaleInvoiceRequest(id); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load invoice.')); }
  },
);

export const createSaleThunk = createAsyncThunk(
  'sales/create',
  async (payload, { rejectWithValue }) => {
    try { return await createSaleRequest(payload); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to create sale.')); }
  },
);

export const updateSaleStatusThunk = createAsyncThunk(
  'sales/updateStatus',
  async ({ id, orderStatus }, { rejectWithValue }) => {
    try { return await updateSaleStatusRequest(id, orderStatus); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to update sale status.')); }
  },
);

export const recordSalePaymentThunk = createAsyncThunk(
  'sales/recordPayment',
  async ({ id, payload }, { rejectWithValue }) => {
    try { return await recordSalePaymentRequest(id, payload); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to record payment.')); }
  },
);

const salesSlice = createSlice({
  name: 'sales',
  initialState,
  reducers: {
    setSalesFilters(state, action) {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearSelectedSale(state) {
      state.selectedSale = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSalesOverviewThunk.pending, (state) => { state.loadingOverview = true; state.error = null; })
      .addCase(fetchSalesOverviewThunk.fulfilled, (state, action) => {
        state.loadingOverview = false;
        state.overview = action.payload.summary;
        state.recentSales = action.payload.recentSales || [];
      })
      .addCase(fetchSalesOverviewThunk.rejected, (state, action) => { state.loadingOverview = false; state.error = action.payload; })
      .addCase(fetchSalesThunk.pending, (state) => { state.loadingList = true; state.error = null; })
      .addCase(fetchSalesThunk.fulfilled, (state, action) => {
        state.loadingList = false;
        state.items = action.payload.sales || [];
        state.pagination = action.payload.pagination || initialState.pagination;
        state.filters = { ...state.filters, ...action.payload.filters };
      })
      .addCase(fetchSalesThunk.rejected, (state, action) => { state.loadingList = false; state.error = action.payload; })
      .addCase(fetchSaleDetailThunk.pending, (state) => { state.loadingDetail = true; state.error = null; })
      .addCase(fetchSaleDetailThunk.fulfilled, (state, action) => { state.loadingDetail = false; state.selectedSale = action.payload; })
      .addCase(fetchSaleDetailThunk.rejected, (state, action) => { state.loadingDetail = false; state.error = action.payload; })
      .addCase(fetchSaleInvoiceThunk.pending, (state) => { state.loadingDetail = true; state.error = null; })
      .addCase(fetchSaleInvoiceThunk.fulfilled, (state, action) => { state.loadingDetail = false; state.selectedSale = action.payload; })
      .addCase(fetchSaleInvoiceThunk.rejected, (state, action) => { state.loadingDetail = false; state.error = action.payload; })
      .addCase(createSaleThunk.pending, (state) => { state.saving = true; state.error = null; })
      .addCase(createSaleThunk.fulfilled, (state) => { state.saving = false; clearSaleIdempotencyKeys(); })
      .addCase(createSaleThunk.rejected, (state, action) => { state.saving = false; state.error = action.payload; })
      .addCase(updateSaleStatusThunk.fulfilled, (state, action) => { if (state.selectedSale) state.selectedSale = { ...state.selectedSale, ...action.payload }; })
      .addCase(recordSalePaymentThunk.fulfilled, (state, action) => {
        clearSaleIdempotencyKeys(action.payload.sale?.id);
        if (state.selectedSale) {
          state.selectedSale = {
            ...state.selectedSale,
            ...action.payload.sale,
            items: state.selectedSale.items || [],
            payments: [
              ...(state.selectedSale.payments || []),
              action.payload.payment,
            ],
          };
        }
      })
      .addCase(switchCompanyThunk.fulfilled, () => initialState)
      .addCase(logoutThunk.fulfilled, () => initialState)
      .addCase(forceSessionCleared, () => initialState);
  },
});

export const { setSalesFilters, clearSelectedSale } = salesSlice.actions;
export const selectSalesState = (state) => state.sales;
export default salesSlice.reducer;
