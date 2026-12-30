import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { extractApiErrorMessage } from '../../auth/services/authApi.js';
import {
  forceSessionCleared,
  logoutThunk,
  switchCompanyThunk,
} from '../../auth/store/authSlice.js';
import {
  createCustomerRequest,
  deleteCustomerRequest,
  fetchCustomerByIdRequest,
  fetchCustomersRequest,
  updateCustomerRequest,
} from '../services/customersApi.js';

const initialState = {
  items: [],
  pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  filters: {
    search: '',
    status: 'all',
    sortBy: 'name',
    sortOrder: 'asc',
    page: 1,
    limit: 20,
  },
  selectedCustomer: null,
  recentSales: [],
  loadingList: false,
  loadingDetail: false,
  saving: false,
  deleting: false,
  error: null,
  bannerError: null,
};

export const fetchCustomersThunk = createAsyncThunk(
  'customers/fetchList',
  async (params, { getState, rejectWithValue }) => {
    const activeParams = params || getState().customers.filters;
    try {
      const data = await fetchCustomersRequest(activeParams);
      return { ...data, filters: activeParams };
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to load customers.'));
    }
  },
);

export const fetchCustomerDetailThunk = createAsyncThunk(
  'customers/fetchDetail',
  async (id, { rejectWithValue }) => {
    try {
      return await fetchCustomerByIdRequest(id);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to load customer details.'));
    }
  },
);

export const createCustomerThunk = createAsyncThunk(
  'customers/create',
  async (payload, { rejectWithValue }) => {
    try {
      return await createCustomerRequest(payload);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to create customer.'));
    }
  },
);

export const updateCustomerThunk = createAsyncThunk(
  'customers/update',
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      return await updateCustomerRequest(id, payload);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to update customer.'));
    }
  },
);

export const deleteCustomerThunk = createAsyncThunk(
  'customers/delete',
  async (id, { rejectWithValue }) => {
    try {
      return await deleteCustomerRequest(id);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to archive customer.'));
    }
  },
);

const customersSlice = createSlice({
  name: 'customers',
  initialState,
  reducers: {
    setCustomerFilters(state, action) {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearSelectedCustomer(state) {
      state.selectedCustomer = null;
      state.recentSales = [];
    },
    clearCustomersError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCustomersThunk.pending, (state) => {
        state.loadingList = true;
        state.error = null;
      })
      .addCase(fetchCustomersThunk.fulfilled, (state, action) => {
        state.loadingList = false;
        state.items = action.payload.customers || [];
        state.pagination = action.payload.pagination || initialState.pagination;
        state.filters = { ...state.filters, ...action.payload.filters };
      })
      .addCase(fetchCustomersThunk.rejected, (state, action) => {
        state.loadingList = false;
        state.error = action.payload || 'Failed to load customers.';
      })
      .addCase(fetchCustomerDetailThunk.pending, (state) => {
        state.loadingDetail = true;
        state.error = null;
      })
      .addCase(fetchCustomerDetailThunk.fulfilled, (state, action) => {
        state.loadingDetail = false;
        state.selectedCustomer = action.payload.customer || null;
        state.recentSales = action.payload.recentSales || [];
        if (action.payload.customer) {
          state.selectedCustomer.orderCount = action.payload.orderCount;
          state.selectedCustomer.totalSpent = action.payload.totalSpent;
          state.selectedCustomer.outstandingBalance = action.payload.outstandingBalance;
        }
      })
      .addCase(fetchCustomerDetailThunk.rejected, (state, action) => {
        state.loadingDetail = false;
        state.error = action.payload || 'Failed to load customer details.';
      })
      .addCase(createCustomerThunk.pending, (state) => { state.saving = true; })
      .addCase(createCustomerThunk.fulfilled, (state) => { state.saving = false; })
      .addCase(createCustomerThunk.rejected, (state) => { state.saving = false; })
      .addCase(updateCustomerThunk.pending, (state) => { state.saving = true; })
      .addCase(updateCustomerThunk.fulfilled, (state, action) => {
        state.saving = false;
        state.selectedCustomer = action.payload;
      })
      .addCase(updateCustomerThunk.rejected, (state) => { state.saving = false; })
      .addCase(deleteCustomerThunk.pending, (state) => { state.deleting = true; })
      .addCase(deleteCustomerThunk.fulfilled, (state) => { state.deleting = false; })
      .addCase(deleteCustomerThunk.rejected, (state) => { state.deleting = false; })
      .addCase(switchCompanyThunk.fulfilled, () => initialState)
      .addCase(logoutThunk.fulfilled, () => initialState)
      .addCase(forceSessionCleared, () => initialState);
  },
});

export const { setCustomerFilters, clearSelectedCustomer, clearCustomersError } =
  customersSlice.actions;
export const selectCustomersState = (state) => state.customers;
export default customersSlice.reducer;
