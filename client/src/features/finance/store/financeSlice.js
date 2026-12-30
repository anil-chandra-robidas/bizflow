import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { extractApiErrorMessage } from '../../auth/services/authApi.js';
import {
  createExpenseRequest,
  createIncomeRequest,
  fetchExpenseByIdRequest,
  fetchExpensesRequest,
  fetchFinanceOverviewRequest,
  fetchIncomeByIdRequest,
  fetchIncomeRequest,
} from '../services/financeApi.js';

const initialState = {
  overview: null,
  income: [],
  expenses: [],
  selectedIncome: null,
  selectedExpense: null,
  incomePagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  expensePagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  loadingOverview: false,
  loadingIncome: false,
  loadingExpenses: false,
  loadingDetail: false,
  saving: false,
  error: null,
};

export const fetchFinanceOverviewThunk = createAsyncThunk('finance/overview', async (_, { rejectWithValue }) => {
  try { return await fetchFinanceOverviewRequest(); }
  catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load finance overview.')); }
});

export const fetchIncomeThunk = createAsyncThunk('finance/income', async (params, { rejectWithValue }) => {
  try { return await fetchIncomeRequest(params); }
  catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load income.')); }
});

export const fetchIncomeByIdThunk = createAsyncThunk('finance/incomeDetail', async (id, { rejectWithValue }) => {
  try { return await fetchIncomeByIdRequest(id); }
  catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load income.')); }
});

export const createIncomeThunk = createAsyncThunk('finance/createIncome', async (payload, { rejectWithValue }) => {
  try { return await createIncomeRequest(payload); }
  catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to record income.')); }
});

export const fetchExpensesThunk = createAsyncThunk('finance/expenses', async (params, { rejectWithValue }) => {
  try { return await fetchExpensesRequest(params); }
  catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load expenses.')); }
});

export const fetchExpenseByIdThunk = createAsyncThunk('finance/expenseDetail', async (id, { rejectWithValue }) => {
  try { return await fetchExpenseByIdRequest(id); }
  catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to load expense.')); }
});

export const createExpenseThunk = createAsyncThunk('finance/createExpense', async (payload, { rejectWithValue }) => {
  try { return await createExpenseRequest(payload); }
  catch (error) { return rejectWithValue(extractApiErrorMessage(error, 'Failed to record expense.')); }
});

const financeSlice = createSlice({
  name: 'finance',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchFinanceOverviewThunk.pending, (state) => { state.loadingOverview = true; state.error = null; })
      .addCase(fetchFinanceOverviewThunk.fulfilled, (state, action) => { state.loadingOverview = false; state.overview = action.payload; })
      .addCase(fetchFinanceOverviewThunk.rejected, (state, action) => { state.loadingOverview = false; state.error = action.payload; })
      .addCase(fetchIncomeThunk.pending, (state) => { state.loadingIncome = true; state.error = null; })
      .addCase(fetchIncomeThunk.fulfilled, (state, action) => { state.loadingIncome = false; state.income = action.payload.income || []; state.incomePagination = action.payload.pagination || initialState.incomePagination; })
      .addCase(fetchIncomeThunk.rejected, (state, action) => { state.loadingIncome = false; state.error = action.payload; })
      .addCase(fetchIncomeByIdThunk.pending, (state) => { state.loadingDetail = true; state.error = null; })
      .addCase(fetchIncomeByIdThunk.fulfilled, (state, action) => { state.loadingDetail = false; state.selectedIncome = action.payload; })
      .addCase(fetchIncomeByIdThunk.rejected, (state, action) => { state.loadingDetail = false; state.error = action.payload; })
      .addCase(createIncomeThunk.pending, (state) => { state.saving = true; state.error = null; })
      .addCase(createIncomeThunk.fulfilled, (state) => { state.saving = false; })
      .addCase(createIncomeThunk.rejected, (state, action) => { state.saving = false; state.error = action.payload; })
      .addCase(fetchExpensesThunk.pending, (state) => { state.loadingExpenses = true; state.error = null; })
      .addCase(fetchExpensesThunk.fulfilled, (state, action) => { state.loadingExpenses = false; state.expenses = action.payload.expenses || []; state.expensePagination = action.payload.pagination || initialState.expensePagination; })
      .addCase(fetchExpensesThunk.rejected, (state, action) => { state.loadingExpenses = false; state.error = action.payload; })
      .addCase(fetchExpenseByIdThunk.pending, (state) => { state.loadingDetail = true; state.error = null; })
      .addCase(fetchExpenseByIdThunk.fulfilled, (state, action) => { state.loadingDetail = false; state.selectedExpense = action.payload; })
      .addCase(fetchExpenseByIdThunk.rejected, (state, action) => { state.loadingDetail = false; state.error = action.payload; })
      .addCase(createExpenseThunk.pending, (state) => { state.saving = true; state.error = null; })
      .addCase(createExpenseThunk.fulfilled, (state) => { state.saving = false; })
      .addCase(createExpenseThunk.rejected, (state, action) => { state.saving = false; state.error = action.payload; });
  },
});

export const selectFinanceState = (state) => state.finance;
export default financeSlice.reducer;
