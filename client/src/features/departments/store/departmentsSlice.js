import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { extractApiErrorMessage } from '../../auth/services/authApi.js';
import { forceSessionCleared, logoutThunk, switchCompanyThunk } from '../../auth/store/authSlice.js';
import {
  archiveDepartmentRequest,
  createDepartmentRequest,
  fetchDepartmentRequest,
  fetchDepartmentsRequest,
  updateDepartmentRequest,
} from '../services/departmentsApi.js';

const initialState = {
  items: [],
  selectedDepartment: null,
  selectedRoster: [],
  pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  filters: { search: '', status: 'all', sortBy: 'name', sortOrder: 'asc', page: 1, limit: 20 },
  loading: false,
  saving: false,
  error: null,
};

export const fetchDepartmentsThunk = createAsyncThunk(
  'departments/list',
  async (params, { rejectWithValue }) => {
    try { return await fetchDepartmentsRequest(params || {}); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load departments.')); }
  },
);

export const fetchDepartmentThunk = createAsyncThunk(
  'departments/detail',
  async (id, { rejectWithValue }) => {
    try { return await fetchDepartmentRequest(id); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load department.')); }
  },
);

export const createDepartmentThunk = createAsyncThunk(
  'departments/create',
  async (payload, { rejectWithValue }) => {
    try { return await createDepartmentRequest(payload); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to create department.')); }
  },
);

export const updateDepartmentThunk = createAsyncThunk(
  'departments/update',
  async ({ id, payload }, { rejectWithValue }) => {
    try { return await updateDepartmentRequest(id, payload); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to update department.')); }
  },
);

export const archiveDepartmentThunk = createAsyncThunk(
  'departments/archive',
  async (id, { rejectWithValue }) => {
    try { return await archiveDepartmentRequest(id); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to archive department.')); }
  },
);

const slice = createSlice({
  name: 'departments',
  initialState,
  reducers: {
    setDepartmentFilters(state, action) {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearDepartmentSelection(state) {
      state.selectedDepartment = null;
      state.selectedRoster = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDepartmentsThunk.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchDepartmentsThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.departments || [];
        state.pagination = action.payload.pagination || initialState.pagination;
      })
      .addCase(fetchDepartmentsThunk.rejected, (state, action) => { state.loading = false; state.error = action.payload; })
      .addCase(fetchDepartmentThunk.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchDepartmentThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.selectedDepartment = action.payload.department || null;
        state.selectedRoster = action.payload.roster || [];
      })
      .addCase(fetchDepartmentThunk.rejected, (state, action) => { state.loading = false; state.error = action.payload; })
      .addCase(createDepartmentThunk.pending, (state) => { state.saving = true; })
      .addCase(createDepartmentThunk.fulfilled, (state) => { state.saving = false; })
      .addCase(createDepartmentThunk.rejected, (state) => { state.saving = false; })
      .addCase(updateDepartmentThunk.pending, (state) => { state.saving = true; })
      .addCase(updateDepartmentThunk.fulfilled, (state) => { state.saving = false; })
      .addCase(updateDepartmentThunk.rejected, (state) => { state.saving = false; })
      .addCase(switchCompanyThunk.fulfilled, () => initialState)
      .addCase(logoutThunk.fulfilled, () => initialState)
      .addCase(forceSessionCleared, () => initialState);
  },
});

export const { setDepartmentFilters, clearDepartmentSelection } = slice.actions;
export const selectDepartmentsState = (state) => state.departments;
export default slice.reducer;
