import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  cancelCompanySelection,
  clearAuthError,
  logoutThunk,
  selectAuthState,
  selectCompanyThunk,
  switchCompanyThunk,
} from '../features/auth/store/authSlice.js';

export function useAuth() {
  const dispatch = useDispatch();
  const auth = useSelector(selectAuthState);

  const hasPermission = useCallback(
    (permission) => auth.permissions.includes(permission),
    [auth.permissions],
  );

  const logout = useCallback(() => dispatch(logoutThunk()), [dispatch]);

  const selectCompany = useCallback(
    (params) => dispatch(selectCompanyThunk(params)),
    [dispatch],
  );

  const switchCompany = useCallback(
    (companyId) => dispatch(switchCompanyThunk({ companyId })),
    [dispatch],
  );

  const clearError = useCallback(() => dispatch(clearAuthError()), [dispatch]);
  const resetCompanySelection = useCallback(() => dispatch(cancelCompanySelection()), [dispatch]);

  return {
    ...auth,
    hasPermission,
    logout,
    selectCompany,
    switchCompany,
    clearError,
    resetCompanySelection,
  };
}
