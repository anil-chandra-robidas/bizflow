import { useNavigate } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import { useAuth } from '../../../hooks/useAuth.js';

export default function SessionWorkspaceGatePage() {
  const navigate = useNavigate();
  const {
    user,
    company,
    membership,
    permissions,
    availableCompanies,
    loading,
    error,
    switchCompany,
    logout,
  } = useAuth();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  async function handleSwitchCompany(event) {
    const nextCompanyId = Number(event.target.value);
    if (!nextCompanyId || nextCompanyId === Number(company?.id)) {
      return;
    }
    await switchCompany(nextCompanyId);
  }

  const initials = (user?.fullName || user?.email || 'BF')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body flex flex-col">
      {/* Topbar matching Stitch AppShell header */}
      <header className="h-[72px] bg-surface-container border-b border-outline px-4 sm:px-6 sticky top-0 z-30 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              hub
            </span>
          </span>
          <div className="min-w-0">
            <div className="font-headline text-title-md text-on-surface leading-tight truncate">
              {company?.name || 'BizFlow ERP'}
            </div>
            <div className="font-mono text-mono-sm text-on-surface-variant truncate">
              {company?.slug || 'workspace'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {availableCompanies.length > 1 && (
            <label className="flex items-center gap-2">
              <span className="hidden sm:inline font-label text-label-sm text-on-surface-variant">
                Company
              </span>
              <select
                aria-label="Switch company workspace"
                value={company?.id || ''}
                onChange={handleSwitchCompany}
                disabled={loading}
                className="rounded bg-surface border border-outline text-on-surface text-body-md px-3 py-1.5 focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {availableCompanies.map((opt) => (
                  <option key={opt.companyId} value={opt.companyId}>
                    {opt.name} ({opt.role?.name})
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="hidden md:flex items-center gap-2.5 pl-3 border-l border-outline">
            <span className="w-8 h-8 rounded-full bg-primary-soft text-on-primary-soft font-label text-label-sm flex items-center justify-center">
              {initials}
            </span>
            <div className="leading-tight">
              <div className="font-label text-label-sm text-on-surface">{user?.fullName}</div>
              <div className="font-body text-label-sm text-on-surface-variant">
                {membership?.role?.name}
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={handleLogout}
          >
            Sign Out
          </Button>
        </div>
      </header>

      <main className="flex-1 p-4 sm:p-6 max-w-4xl w-full mx-auto flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-on-surface">
            Authenticated Session Active
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Phase 3 authentication gate verified. Dashboard and ERP business modules will be
            implemented in the next approved phase.
          </p>
        </div>

        <AlertBanner variant="error" message={error} />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <section className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">
              Signed-In User
            </span>
            <div className="font-title text-title-lg text-on-surface">{user?.fullName}</div>
            <div className="font-body text-body-md text-on-surface-variant break-all">
              {user?.email}
            </div>
          </section>

          <section className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">
              Active Company
            </span>
            <div className="font-title text-title-lg text-on-surface">{company?.name}</div>
            <div className="font-mono text-mono-sm text-on-surface-variant">
              {company?.slug} • {company?.currencyCode}
            </div>
          </section>

          <section className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">
              Company Role & Scope
            </span>
            <div className="font-title text-title-lg text-on-surface">
              {membership?.role?.name}
            </div>
            <div className="font-body text-body-md text-on-surface-variant tabular-nums">
              {permissions.length} granted permission{permissions.length === 1 ? '' : 's'}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
