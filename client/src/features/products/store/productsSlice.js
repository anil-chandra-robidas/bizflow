import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { extractApiErrorMessage } from '../../auth/services/authApi.js';
import {
  forceSessionCleared,
  logoutThunk,
  switchCompanyThunk,
} from '../../auth/store/authSlice.js';
import {
  createProductRequest,
  deleteProductRequest,
  fetchProductByIdRequest,
  fetchProductsRequest,
  updateProductRequest,
} from '../services/productsApi.js';

const initialState = {
  items: [],
  pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
  filters: {
    search: '',
    categoryId: '',
    status: 'all',
    stockStatus: 'all',
    sortBy: 'name',
    sortOrder: 'asc',
    page: 1,
    limit: 10,
  },
  selectedProduct: null,
  selectedMovements: [],
  loadingList: false,
  loadingDetail: false,
  saving: false,
  deleting: false,
  error: null,
};

export const fetchProductsThunk = createAsyncThunk(
  'products/fetchList',
  async (params, { getState, rejectWithValue }) => {
    const activeParams = params || getState().products.filters;
    try {
      const data = await fetchProductsRequest(activeParams);
      return { ...data, filters: activeParams };
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to load products.'));
    }
  },
);

export const fetchProductDetailThunk = createAsyncThunk(
  'products/fetchDetail',
  async (id, { rejectWithValue }) => {
    try {
      return await fetchProductByIdRequest(id);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to load product details.'));
    }
  },
);

export const createProductThunk = createAsyncThunk(
  'products/create',
  async (payload, { rejectWithValue }) => {
    try {
      return await createProductRequest(payload);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to create product.'));
    }
  },
);

export const updateProductThunk = createAsyncThunk(
  'products/update',
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      return await updateProductRequest(id, payload);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to update product.'));
    }
  },
);

export const deleteProductThunk = createAsyncThunk(
  'products/delete',
  async (id, { rejectWithValue }) => {
    try {
      return await deleteProductRequest(id);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to archive product.'));
    }
  },
);

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {
    setProductFilters(state, action) {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearSelectedProduct(state) {
      state.selectedProduct = null;
      state.selectedMovements = [];
    },
    clearProductsError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProductsThunk.pending, (state) => {
        state.loadingList = true;
        state.error = null;
      })
      .addCase(fetchProductsThunk.fulfilled, (state, action) => {
        state.loadingList = false;
        state.items = action.payload.products || [];
        state.pagination = action.payload.pagination || initialState.pagination;
        state.filters = { ...state.filters, ...action.payload.filters };
      })
      .addCase(fetchProductsThunk.rejected, (state, action) => {
        state.loadingList = false;
        state.error = action.payload || 'Failed to load products.';
      })
      .addCase(fetchProductDetailThunk.pending, (state) => {
        state.loadingDetail = true;
        state.error = null;
      })
      .addCase(fetchProductDetailThunk.fulfilled, (state, action) => {
        state.loadingDetail = false;
        state.selectedProduct = action.payload.product || null;
        state.selectedMovements = action.payload.recentMovements || [];
      })
      .addCase(fetchProductDetailThunk.rejected, (state, action) => {
        state.loadingDetail = false;
        state.error = action.payload || 'Failed to load product details.';
      })
      .addCase(createProductThunk.pending, (state) => {
        state.saving = true;
      })
      .addCase(createProductThunk.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(createProductThunk.rejected, (state) => {
        state.saving = false;
      })
      .addCase(updateProductThunk.pending, (state) => {
        state.saving = true;
      })
      .addCase(updateProductThunk.fulfilled, (state, action) => {
        state.saving = false;
        state.selectedProduct = action.payload;
      })
      .addCase(updateProductThunk.rejected, (state) => {
        state.saving = false;
      })
      .addCase(deleteProductThunk.pending, (state) => {
        state.deleting = true;
      })
      .addCase(deleteProductThunk.fulfilled, (state) => {
        state.deleting = false;
      })
      .addCase(deleteProductThunk.rejected, (state) => {
        state.deleting = false;
      })
      .addCase(switchCompanyThunk.fulfilled, () => initialState)
      .addCase(logoutThunk.fulfilled, () => initialState)
      .addCase(forceSessionCleared, () => initialState);
  },
});

export const { setProductFilters, clearSelectedProduct, clearProductsError } =
  productsSlice.actions;
export const selectProductsState = (state) => state.products;
export default productsSlice.reducer;
