import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { extractApiErrorMessage } from '../../auth/services/authApi.js';
import { forceSessionCleared, logoutThunk, switchCompanyThunk } from '../../auth/store/authSlice.js';
import {
  archiveEmployeeRequest,
  createEmployeeRequest,
  fetchEmployeeRequest,
  fetchEmployeesRequest,
  restoreEmployeeRequest,
  updateEmployeeRequest,
  updateEmployeeStatusRequest,
} from '../services/employeesApi.js';

const initialState = {
  items: [],
  selectedEmployee: null,
  pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  filters: {
    search: '',
    departmentId: '',
    status: 'all',
    employmentType: 'all',
    sortBy: 'fullName',
    sortOrder: 'asc',
    page: 1,
    limit: 20,
  },
  loading: false,
  saving: false,
  error: null,
};

export const fetchEmployeesThunk = createAsyncThunk(
  'employees/list',
  async (params, { rejectWithValue }) => {
    try { return await fetchEmployeesRequest(params || {}); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load employees.')); }
  },
);

export const fetchEmployeeThunk = createAsyncThunk(
  'employees/detail',
  async (id, { rejectWithValue }) => {
    try { return await fetchEmployeeRequest(id); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load employee.')); }
  },
);

export const createEmployeeThunk = createAsyncThunk(
  'employees/create',
  async (payload, { rejectWithValue }) => {
    try { return await createEmployeeRequest(payload); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to create employee.')); }
  },
);

export const updateEmployeeThunk = createAsyncThunk(
  'employees/update',
  async ({ id, payload }, { rejectWithValue }) => {
    try { return await updateEmployeeRequest(id, payload); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to update employee.')); }
  },
);

export const updateEmployeeStatusThunk = createAsyncThunk(
  'employees/status',
  async ({ id, status }, { rejectWithValue }) => {
    try { return await updateEmployeeStatusRequest(id, status); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to update employee status.')); }
  },
);

export const restoreEmployeeThunk = createAsyncThunk(
  'employees/restore',
  async ({ id, status = 'active' }, { rejectWithValue }) => {
    try { return await restoreEmployeeRequest(id, status); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to restore employee.')); }
  },
);

export const archiveEmployeeThunk = createAsyncThunk(
  'employees/archive',
  async (id, { rejectWithValue }) => {
    try { return await archiveEmployeeRequest(id); }
    catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to archive employee.')); }
  },
);

const slice = createSlice({
  name: 'employees',
  initialState,
  reducers: {
    setEmployeeFilters(state, action) {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearEmployeeSelection(state) {
      state.selectedEmployee = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchEmployeesThunk.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchEmployeesThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.employees || [];
        state.pagination = action.payload.pagination || initialState.pagination;
      })
      .addCase(fetchEmployeesThunk.rejected, (state, action) => { state.loading = false; state.error = action.payload; })
      .addCase(fetchEmployeeThunk.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchEmployeeThunk.fulfilled, (state, action) => { state.loading = false; state.selectedEmployee = action.payload; })
      .addCase(fetchEmployeeThunk.rejected, (state, action) => { state.loading = false; state.error = action.payload; })
      .addCase(createEmployeeThunk.pending, (state) => { state.saving = true; })
      .addCase(createEmployeeThunk.fulfilled, (state) => { state.saving = false; })
      .addCase(createEmployeeThunk.rejected, (state) => { state.saving = false; })
      .addCase(updateEmployeeThunk.pending, (state) => { state.saving = true; })
      .addCase(updateEmployeeThunk.fulfilled, (state) => { state.saving = false; })
      .addCase(updateEmployeeThunk.rejected, (state) => { state.saving = false; })
      .addCase(switchCompanyThunk.fulfilled, () => initialState)
      .addCase(logoutThunk.fulfilled, () => initialState)
      .addCase(forceSessionCleared, () => initialState);
  },
});

export const { setEmployeeFilters, clearEmployeeSelection } = slice.actions;
export const selectEmployeesState = (state) => state.employees;
export default slice.reducer;
