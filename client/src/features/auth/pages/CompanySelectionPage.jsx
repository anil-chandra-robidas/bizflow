import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import AuthLayout from '../../../layouts/AuthLayout.jsx';
import { selectCompanyThunk } from '../store/authSlice.js';

export default function CompanySelectionPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    isAuthenticated,
    sessionChecked,
    requiresCompanySelection,
    selectionToken,
    pendingCompanies,
    rememberMe,
    loading,
    error,
    selectCompany,
    resetCompanySelection,
    clearError,
  } = useAuth();

  const [selectedCompanyId, setSelectedCompanyId] = useState(
    () => pendingCompanies[0]?.companyId || null,
  );
  const [localError, setLocalError] = useState(null);

  useEffect(() => {
    clearError();
  }, [clearError]);

  useEffect(() => {
    if (!selectedCompanyId && pendingCompanies.length > 0) {
      setSelectedCompanyId(pendingCompanies[0].companyId);
    }
  }, [pendingCompanies, selectedCompanyId]);

  if (!sessionChecked) {
    return null;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!requiresCompanySelection || !selectionToken || pendingCompanies.length === 0) {
    return <Navigate to="/login" replace />;
  }

  const redirectTarget = location.state?.from?.pathname || '/dashboard';

  async function handleSubmit(event) {
    event.preventDefault();
    setLocalError(null);
    clearError();

    if (!selectedCompanyId) {
      setLocalError('Please select a company workspace to continue.');
      return;
    }

    const action = await selectCompany({
      selectionToken,
      companyId: selectedCompanyId,
      rememberMe,
    });

    if (selectCompanyThunk.fulfilled.match(action)) {
      navigate(redirectTarget, { replace: true });
    }
  }

  function handleBackToLogin() {
    resetCompanySelection();
    navigate('/login', { replace: true });
  }

  const displayedError = localError || error;

  return (
    <AuthLayout
      variant="centered"
      headerAction={
        <button
          type="button"
          onClick={handleBackToLogin}
          className="inline-flex items-center gap-1.5 font-label text-label-lg text-on-surface-variant hover:text-on-surface"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_back
          </span>
          <span>Switch Account</span>
        </button>
      }
    >
      <div className="w-full max-w-lg bg-surface-container border border-outline rounded-lg p-6 sm:p-8 shadow-sm flex flex-col gap-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded bg-primary-soft text-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              apartment
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">
              Select company workspace
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Signed in as{' '}
              <span className="font-label text-on-surface">{user?.fullName || user?.email}</span>.
              Choose which organization to open.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-3" role="radiogroup" aria-label="Available companies">
            {pendingCompanies.map((item) => {
              const isSelected = Number(selectedCompanyId) === Number(item.companyId);

              return (
                <button
                  key={item.companyId}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={loading}
                  onClick={() => {
                    setSelectedCompanyId(item.companyId);
                    if (localError) setLocalError(null);
                    if (error) clearError();
                  }}
                  className={[
                    'w-full text-left rounded-md border p-4 transition-colors duration-state-change ease-state-change flex items-center justify-between gap-4 focus:outline-none focus:ring-2 focus:ring-primary/30',
                    isSelected
                      ? 'border-primary bg-primary-soft/40'
                      : 'border-outline bg-surface-container hover:bg-surface-container-low',
                  ].join(' ')}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={[
                        'w-10 h-10 rounded flex items-center justify-center shrink-0',
                        isSelected
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-low text-on-surface-variant',
                      ].join(' ')}
                    >
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        apartment
                      </span>
                    </span>
                    <div className="min-w-0">
                      <div className="font-title text-title-md text-on-surface truncate">
                        {item.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="font-mono text-mono-sm text-on-surface-variant">
                          {item.slug}
                        </span>
                        <span className="text-outline">•</span>
                        <span className="font-label text-label-sm text-on-surface-variant uppercase">
                          {item.currencyCode}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="px-2.5 py-0.5 rounded-full bg-primary-soft text-on-primary-soft font-label text-label-sm">
                      {item.role?.name}
                    </span>
                    <span
                      className={[
                        'material-symbols-outlined text-title-lg',
                        isSelected ? 'text-primary' : 'text-outline',
                      ].join(' ')}
                      aria-hidden="true"
                    >
                      {isSelected ? 'check_circle' : 'radio_button_unchecked'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <AlertBanner variant="error" message={displayedError} />

          <Button type="submit" variant="primary" fullWidth loading={loading} icon="login">
            {loading ? 'Opening Workspace...' : 'Continue to Workspace'}
          </Button>
        </form>

        <div className="pt-4 border-t border-outline text-center">
          <button
            type="button"
            onClick={handleBackToLogin}
            className="inline-flex items-center gap-1.5 font-label text-label-lg text-on-surface-variant hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Sign In</span>
          </button>
        </div>
      </div>
    </AuthLayout>
  );
}
