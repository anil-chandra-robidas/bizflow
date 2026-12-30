import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import {
  extractApiErrorMessage,
  fetchMeRequest,
  loginRequest,
  logoutRequest,
  selectCompanyRequest,
  switchCompanyRequest,
} from '../services/authApi.js';
import {
  clearAllAuthStorage,
  clearSelectionState,
  getAccessToken,
  getSelectionState,
  setAccessToken,
  setSelectionState,
} from '../utils/tokenStorage.js';

const persistedSelection = getSelectionState();

const initialState = {
  user: persistedSelection?.user || null,
  company: null,
  membership: null,
  permissions: [],
  availableCompanies: [],
  isAuthenticated: false,
  requiresCompanySelection: Boolean(persistedSelection?.selectionToken),
  selectionToken: persistedSelection?.selectionToken || null,
  pendingCompanies: persistedSelection?.companies || [],
  rememberMe: persistedSelection?.rememberMe ?? true,
  sessionChecked: !getAccessToken(),
  loading: false,
  error: null,
};

export const loginThunk = createAsyncThunk(
  'auth/login',
  async ({ email, password, rememberMe = true }, { rejectWithValue }) => {
    try {
      const payload = await loginRequest({ email, password });

      if (payload.requiresCompanySelection) {
        clearAllAuthStorage();
        setSelectionState({
          selectionToken: payload.selectionToken,
          user: payload.user,
          companies: payload.companies,
          rememberMe,
        });
        return { ...payload, rememberMe };
      }

      clearSelectionState();
      setAccessToken(payload.token, { rememberMe });
      return { ...payload, rememberMe };
    } catch (error) {
      return rejectWithValue(extractApiErrorMessage(error, 'Sign in failed. Please try again.'));
    }
  },
);

export const selectCompanyThunk = createAsyncThunk(
  'auth/selectCompany',
  async ({ selectionToken, companyId, rememberMe = true }, { rejectWithValue }) => {
    try {
      const payload = await selectCompanyRequest({ selectionToken, companyId });
      clearSelectionState();
      setAccessToken(payload.token, { rememberMe });
      return payload;
    } catch (error) {
      return rejectWithValue(
        extractApiErrorMessage(error, 'Unable to select the requested company.'),
      );
    }
  },
);

export const switchCompanyThunk = createAsyncThunk(
  'auth/switchCompany',
  async ({ companyId }, { getState, rejectWithValue }) => {
    try {
      const rememberMe = getState().auth?.rememberMe ?? true;
      const payload = await switchCompanyRequest({ companyId });
      setAccessToken(payload.token, { rememberMe });
      return payload;
    } catch (error) {
      return rejectWithValue(
        extractApiErrorMessage(error, 'Unable to switch to the selected company.'),
      );
    }
  },
);

export const hydrateSessionThunk = createAsyncThunk(
  'auth/hydrateSession',
  async (_, { rejectWithValue }) => {
    const token = getAccessToken();
    if (!token) {
      return rejectWithValue(null);
    }

    try {
      const payload = await fetchMeRequest();
      return payload;
    } catch (error) {
      clearAllAuthStorage();
      return rejectWithValue(extractApiErrorMessage(error, 'Session expired. Please sign in again.'));
    }
  },
);

export const logoutThunk = createAsyncThunk('auth/logout', async () => {
  try {
    if (getAccessToken()) {
      await logoutRequest();
    }
  } catch {
    // Always clear client session state even if the token already expired server-side
  } finally {
    clearAllAuthStorage();
  }
  return true;
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearAuthError(state) {
      state.error = null;
    },
    cancelCompanySelection(state) {
      clearSelectionState();
      state.requiresCompanySelection = false;
      state.selectionToken = null;
      state.pendingCompanies = [];
      state.user = null;
      state.error = null;
    },
    forceSessionCleared(state) {
      clearAllAuthStorage();
      state.user = null;
      state.company = null;
      state.membership = null;
      state.permissions = [];
      state.availableCompanies = [];
      state.isAuthenticated = false;
      state.requiresCompanySelection = false;
      state.selectionToken = null;
      state.pendingCompanies = [];
      state.sessionChecked = true;
      state.loading = false;
    },
  },
  extraReducers: (builder) => {
    builder
      // Login
      .addCase(loginThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.sessionChecked = true;
        state.rememberMe = action.payload.rememberMe;

        if (action.payload.requiresCompanySelection) {
          state.isAuthenticated = false;
          state.requiresCompanySelection = true;
          state.selectionToken = action.payload.selectionToken;
          state.pendingCompanies = action.payload.companies || [];
          state.user = action.payload.user;
          state.company = null;
          state.membership = null;
          state.permissions = [];
          state.availableCompanies = [];
        } else {
          state.isAuthenticated = true;
          state.requiresCompanySelection = false;
          state.selectionToken = null;
          state.pendingCompanies = [];
          state.user = action.payload.user;
          state.company = action.payload.company;
          state.membership = action.payload.membership;
          state.permissions = action.payload.permissions || [];
          state.availableCompanies = action.payload.company
            ? [
                {
                  companyId: action.payload.company.id,
                  membershipId: action.payload.membership?.id,
                  name: action.payload.company.name,
                  slug: action.payload.company.slug,
                  currencyCode: action.payload.company.currencyCode,
                  subscriptionPlan: action.payload.company.subscriptionPlan,
                  role: action.payload.membership?.role,
                },
              ]
            : [];
        }
      })
      .addCase(loginThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Sign in failed.';
      })

      // Select company
      .addCase(selectCompanyThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(selectCompanyThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.sessionChecked = true;
        state.isAuthenticated = true;
        state.requiresCompanySelection = false;
        state.selectionToken = null;
        if (state.pendingCompanies.length > 0) {
          state.availableCompanies = state.pendingCompanies;
        }
        state.pendingCompanies = [];
        state.user = action.payload.user;
        state.company = action.payload.company;
        state.membership = action.payload.membership;
        state.permissions = action.payload.permissions || [];
      })
      .addCase(selectCompanyThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Company selection failed.';
      })

      // Switch company
      .addCase(switchCompanyThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(switchCompanyThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.isAuthenticated = true;
        state.user = action.payload.user;
        state.company = action.payload.company;
        state.membership = action.payload.membership;
        state.permissions = action.payload.permissions || [];
      })
      .addCase(switchCompanyThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to switch company.';
      })

      // Hydrate session (/api/auth/me)
      .addCase(hydrateSessionThunk.pending, (state) => {
        state.sessionChecked = false;
      })
      .addCase(hydrateSessionThunk.fulfilled, (state, action) => {
        state.sessionChecked = true;
        state.isAuthenticated = true;
        state.requiresCompanySelection = false;
        state.selectionToken = null;
        state.pendingCompanies = [];
        state.user = action.payload.user;
        state.company = action.payload.company;
        state.membership = action.payload.membership;
        state.permissions = action.payload.permissions || [];
        state.availableCompanies = action.payload.availableCompanies || [];
        state.error = null;
      })
      .addCase(hydrateSessionThunk.rejected, (state) => {
        state.sessionChecked = true;
        state.isAuthenticated = false;
        state.company = null;
        state.membership = null;
        state.permissions = [];
        state.availableCompanies = [];
      })

      // Logout
      .addCase(logoutThunk.pending, (state) => {
        state.loading = true;
      })
      .addCase(logoutThunk.fulfilled, (state) => {
        state.loading = false;
        state.user = null;
        state.company = null;
        state.membership = null;
        state.permissions = [];
        state.availableCompanies = [];
        state.isAuthenticated = false;
        state.requiresCompanySelection = false;
        state.selectionToken = null;
        state.pendingCompanies = [];
        state.sessionChecked = true;
        state.error = null;
      });
  },
});

export const { clearAuthError, cancelCompanySelection, forceSessionCleared } = authSlice.actions;

export const selectAuthState = (state) => state.auth;
export const selectIsAuthenticated = (state) => state.auth.isAuthenticated;
export const selectAuthUser = (state) => state.auth.user;
export const selectAuthCompany = (state) => state.auth.company;
export const selectPermissions = (state) => state.auth.permissions;
export const selectHasPermission = (permission) => (state) =>
  state.auth.permissions.includes(permission);

export default authSlice.reducer;
