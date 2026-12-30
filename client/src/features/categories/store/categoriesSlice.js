import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { extractApiErrorMessage } from '../../auth/services/authApi.js';
import {
  forceSessionCleared,
  logoutThunk,
  switchCompanyThunk,
} from '../../auth/store/authSlice.js';
import {
  createCategoryRequest,
  deleteCategoryRequest,
  fetchCategoriesRequest,
  updateCategoryRequest,
} from '../services/categoriesApi.js';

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
  loading: false,
  saving: false,
  deleting: false,
  error: null,
};

export const fetchCategoriesThunk = createAsyncThunk(
  'categories/fetchList',
  async (params, { getState, rejectWithValue }) => {
    const activeParams = params || getState().categories.filters;
    try {
      const data = await fetchCategoriesRequest(activeParams);
      return { ...data, filters: activeParams };
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to load categories.'));
    }
  },
);

export const createCategoryThunk = createAsyncThunk(
  'categories/create',
  async (payload, { rejectWithValue }) => {
    try {
      return await createCategoryRequest(payload);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to create category.'));
    }
  },
);

export const updateCategoryThunk = createAsyncThunk(
  'categories/update',
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      return await updateCategoryRequest(id, payload);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to update category.'));
    }
  },
);

export const deleteCategoryThunk = createAsyncThunk(
  'categories/delete',
  async (id, { rejectWithValue }) => {
    try {
      return await deleteCategoryRequest(id);
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Failed to delete category.'));
    }
  },
);

const categoriesSlice = createSlice({
  name: 'categories',
  initialState,
  reducers: {
    setCategoryFilters(state, action) {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearCategoryError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCategoriesThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCategoriesThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.categories || [];
        state.pagination = action.payload.pagination || initialState.pagination;
        state.filters = { ...state.filters, ...action.payload.filters };
      })
      .addCase(fetchCategoriesThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to load categories.';
      })
      .addCase(createCategoryThunk.pending, (state) => {
        state.saving = true;
      })
      .addCase(createCategoryThunk.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(createCategoryThunk.rejected, (state) => {
        state.saving = false;
      })
      .addCase(updateCategoryThunk.pending, (state) => {
        state.saving = true;
      })
      .addCase(updateCategoryThunk.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(updateCategoryThunk.rejected, (state) => {
        state.saving = false;
      })
      .addCase(deleteCategoryThunk.pending, (state) => {
        state.deleting = true;
      })
      .addCase(deleteCategoryThunk.fulfilled, (state) => {
        state.deleting = false;
      })
      .addCase(deleteCategoryThunk.rejected, (state) => {
        state.deleting = false;
      })
      .addCase(switchCompanyThunk.fulfilled, () => initialState)
      .addCase(logoutThunk.fulfilled, () => initialState)
      .addCase(forceSessionCleared, () => initialState);
  },
});

export const { setCategoryFilters, clearCategoryError } = categoriesSlice.actions;
export const selectCategoriesState = (state) => state.categories;
export default categoriesSlice.reducer;
