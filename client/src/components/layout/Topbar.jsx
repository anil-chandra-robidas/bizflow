import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import {
  clearSearchResults,
  fetchNotificationsThunk,
  searchWorkspaceThunk,
  selectDashboardState,
} from '../../features/dashboard/store/dashboardSlice.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { formatCompactCurrency, formatRelativeTime, getInitials } from '../../utils/formatters.js';
import Breadcrumbs from './Breadcrumbs.jsx';

const NOTIF_ICON = {
  danger: { icon: 'error', tone: 'bg-danger-bg text-danger' },
  warning: { icon: 'warning', tone: 'bg-warning-bg text-warning-text' },
  info: { icon: 'notifications', tone: 'bg-primary-soft text-primary' },
};

export default function Topbar({ onOpenMobileSidebar, mobileSidebarOpen = false }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const {
    user,
    company,
    membership,
    permissions,
    availableCompanies,
    loading: authLoading,
    hasPermission,
    switchCompany,
    logout,
  } = useAuth();
  const { notifications, loadingNotifications, search } = useSelector(selectDashboardState);

  const [openMenu, setOpenMenu] = useState(null); // 'company' | 'notifications' | 'help' | 'profile' | null
  const [searchInput, setSearchInput] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  const debouncedSearch = useDebounce(searchInput, 260);
  const headerRef = useRef(null);

  const canSearch =
    hasPermission('dashboard:read') ||
    hasPermission('products:read') ||
    hasPermission('customers:read') ||
    hasPermission('sales:read');

  const canLoadNotifications =
    hasPermission('dashboard:read') ||
    hasPermission('inventory:read') ||
    hasPermission('sales:read');

  useEffect(() => {
    if (company?.id && canLoadNotifications) {
      dispatch(fetchNotificationsThunk());
    }
  }, [dispatch, company?.id, canLoadNotifications]);

  useEffect(() => {
    if (!canSearch) return;
    const trimmed = debouncedSearch.trim();
    if (trimmed.length >= 2) {
      dispatch(searchWorkspaceThunk(trimmed));
      setSearchOpen(true);
    } else {
      dispatch(clearSearchResults());
      setSearchOpen(false);
    }
  }, [debouncedSearch, canSearch, dispatch]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setOpenMenu(null);
        setSearchOpen(false);
      }
    }
    function handleEscape(event) {
      if (event.key === 'Escape') {
        setOpenMenu(null);
        setSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  function toggleMenu(name) {
    setSearchOpen(false);
    setOpenMenu((prev) => (prev === name ? null : name));
    if (name === 'notifications' && openMenu !== 'notifications' && canLoadNotifications) {
      dispatch(fetchNotificationsThunk());
    }
  }

  async function handleSwitchCompany(targetCompanyId) {
    setOpenMenu(null);
    if (!targetCompanyId || Number(targetCompanyId) === Number(company?.id)) {
      return;
    }
    await switchCompany(targetCompanyId);
  }

  async function handleLogout() {
    setOpenMenu(null);
    await logout();
    navigate('/login', { replace: true });
  }

  const initials = getInitials(user?.fullName || user?.email);
  const hasSearchResults =
    search.products.length > 0 || search.customers.length > 0 || search.sales.length > 0;
  const unreadCount = Number(notifications?.unreadCount || 0);

  return (
    <header
      ref={headerRef}
      className="h-[72px] bg-surface-container border-b border-outline px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30"
    >
      {/* Left: Mobile Sidebar Toggle + Breadcrumbs */}
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Toggle sidebar"
          aria-expanded={mobileSidebarOpen}
          className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-outline text-on-surface hover:bg-surface-container-low shrink-0"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            menu
          </span>
        </button>

        <Breadcrumbs />
      </div>

      {/* Right: Search, Company Switcher, Notifications, Help, Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Global Search */}
        {canSearch && (
          <div className="relative hidden md:flex items-center w-44 lg:w-60 xl:w-72">
            <span
              className="material-symbols-outlined absolute left-3 text-on-surface-variant text-title-md pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchInput}
              onFocus={() => {
                if (searchInput.trim().length >= 2) setSearchOpen(true);
              }}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search orders, SKU, customers..."
              aria-label="Search workspace"
              className="w-full rounded bg-surface border border-outline text-on-surface placeholder-on-surface-variant pl-9 pr-3 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            />

            {searchOpen && (
              <div
                role="region"
                aria-label="Search results"
                className="absolute top-full left-0 right-0 mt-2 bg-surface-container border border-outline rounded-md shadow-lg z-40 max-h-96 overflow-y-auto p-2"
              >
                {search.loading ? (
                  <div className="px-3 py-4 font-body text-body-md text-on-surface-variant text-center">
                    Searching workspace...
                  </div>
                ) : search.error ? (
                  <div className="px-3 py-3 font-body text-body-md text-danger">{search.error}</div>
                ) : !hasSearchResults ? (
                  <div className="px-3 py-4 font-body text-body-md text-on-surface-variant text-center">
                    No matching products, customers, or invoices.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {search.products.length > 0 && (
                      <div>
                        <div className="px-2 py-1 font-label text-label-sm text-on-surface-variant uppercase">
                          Products
                        </div>
                        {search.products.map((item) => (
                          <Link
                            key={`p-${item.id}`}
                            to={item.href}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded hover:bg-surface-container-low"
                          >
                            <div className="min-w-0">
                              <div className="font-label text-label-lg text-on-surface truncate">
                                {item.name}
                              </div>
                              <div className="font-mono text-mono-sm text-on-surface-variant">
                                {item.sku} • {item.stockQuantity} in stock
                              </div>
                            </div>
                            <span className="font-body text-body-md text-on-surface tabular-nums shrink-0">
                              {formatCompactCurrency(item.sellingPrice, company?.currencyCode)}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}

                    {search.customers.length > 0 && (
                      <div>
                        <div className="px-2 py-1 font-label text-label-sm text-on-surface-variant uppercase">
                          Customers
                        </div>
                        {search.customers.map((item) => (
                          <Link
                            key={`c-${item.id}`}
                            to={item.href}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded hover:bg-surface-container-low"
                          >
                            <div className="min-w-0">
                              <div className="font-label text-label-lg text-on-surface truncate">
                                {item.name}
                              </div>
                              <div className="font-body text-label-sm text-on-surface-variant truncate">
                                {item.email || item.contactPerson || 'Customer'}
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}

                    {search.sales.length > 0 && (
                      <div>
                        <div className="px-2 py-1 font-label text-label-sm text-on-surface-variant uppercase">
                          Sales Invoices
                        </div>
                        {search.sales.map((item) => (
                          <Link
                            key={`s-${item.id}`}
                            to={item.href}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded hover:bg-surface-container-low"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-mono-sm text-on-surface">
                                {item.invoiceNumber}
                              </div>
                              <div className="font-body text-label-sm text-on-surface-variant truncate">
                                {item.customerName}
                              </div>
                            </div>
                            <span className="font-body text-body-md text-on-surface tabular-nums shrink-0">
                              {formatCompactCurrency(item.grandTotal, company?.currencyCode)}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Company Switcher */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('company')}
            aria-label="Company switcher"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'company'}
            disabled={authLoading}
            className="inline-flex items-center gap-2 h-9 px-2.5 sm:px-3 rounded border border-outline bg-surface text-on-surface hover:bg-surface-container-low transition-colors duration-state-change"
          >
            <span
              className="material-symbols-outlined text-title-md text-primary shrink-0"
              aria-hidden="true"
            >
              apartment
            </span>
            <span className="hidden lg:inline font-label text-label-lg max-w-[140px] truncate">
              {company?.name || 'Workspace'}
            </span>
            <span
              className="material-symbols-outlined text-title-md text-on-surface-variant"
              aria-hidden="true"
            >
              expand_more
            </span>
          </button>

          {openMenu === 'company' && (
            <div
              role="menu"
              aria-label="Company workspaces"
              className="absolute right-0 mt-2 w-72 bg-surface-container border border-outline rounded-md shadow-lg z-40 py-2"
            >
              <div className="px-3.5 py-2 border-b border-outline">
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Active Workspace
                </div>
                <div className="font-title text-title-md text-on-surface truncate mt-0.5">
                  {company?.name}
                </div>
                <div className="font-mono text-mono-sm text-on-surface-variant truncate">
                  {company?.slug} • {company?.currencyCode}
                </div>
              </div>

              {availableCompanies.length > 1 ? (
                <div className="py-1">
                  <div className="px-3.5 py-1.5 font-label text-label-sm text-on-surface-variant uppercase">
                    Switch Company
                  </div>
                  {availableCompanies.map((opt) => {
                    const isCurrent = Number(opt.companyId) === Number(company?.id);
                    return (
                      <button
                        key={opt.companyId}
                        type="button"
                        role="menuitem"
                        onClick={() => handleSwitchCompany(opt.companyId)}
                        className={[
                          'w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 transition-colors',
                          isCurrent
                            ? 'bg-primary-soft/60 text-on-primary-soft'
                            : 'hover:bg-surface-container-low text-on-surface',
                        ].join(' ')}
                      >
                        <div className="min-w-0">
                          <div className="font-label text-label-lg truncate">{opt.name}</div>
                          <div className="font-label text-label-sm text-on-surface-variant truncate">
                            {opt.role?.name || 'Member'} • {opt.currencyCode || 'USD'}
                          </div>
                        </div>
                        {isCurrent && (
                          <span
                            className="material-symbols-outlined text-title-md text-primary shrink-0"
                            aria-hidden="true"
                          >
                            check_circle
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="px-3.5 py-2.5 font-body text-label-sm text-on-surface-variant">
                  Your account is scoped to this company workspace.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Notification Bell UI */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('notifications')}
            aria-label="Notifications"
            aria-haspopup="true"
            aria-expanded={openMenu === 'notifications'}
            className="relative inline-flex items-center justify-center w-9 h-9 rounded border border-outline text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              notifications
            </span>
            {unreadCount > 0 && (
              <span
                aria-label={`${unreadCount} unread alerts`}
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-danger"
              />
            )}
          </button>

          {openMenu === 'notifications' && (
            <div
              role="region"
              aria-label="Workspace notifications"
              className="absolute right-0 mt-2 w-80 sm:w-96 bg-surface-container border border-outline rounded-md shadow-lg z-40 overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-outline flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-title text-title-md text-on-surface">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-danger-bg text-danger font-label text-label-sm tabular-nums">
                      {unreadCount} alert{unreadCount === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
                {canLoadNotifications && (
                  <button
                    type="button"
                    onClick={() => dispatch(fetchNotificationsThunk())}
                    className="font-label text-label-sm text-primary hover:underline"
                  >
                    Refresh
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-outline">
                {loadingNotifications && (!notifications?.items || notifications.items.length === 0) ? (
                  <div className="px-4 py-6 text-center font-body text-body-md text-on-surface-variant">
                    Loading notifications...
                  </div>
                ) : !notifications?.items || notifications.items.length === 0 ? (
                  <div className="px-4 py-6 text-center font-body text-body-md text-on-surface-variant">
                    All caught up. No active alerts for {company?.name}.
                  </div>
                ) : (
                  notifications.items.map((item) => {
                    const meta = NOTIF_ICON[item.type] || NOTIF_ICON.info;
                    return (
                      <Link
                        key={item.id}
                        to={item.href || '/dashboard'}
                        onClick={() => setOpenMenu(null)}
                        className="px-4 py-3 flex items-start gap-3 hover:bg-surface-container-low transition-colors"
                      >
                        <span
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${meta.tone}`}
                        >
                          <span
                            className="material-symbols-outlined text-title-md"
                            aria-hidden="true"
                          >
                            {meta.icon}
                          </span>
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-label text-label-lg text-on-surface truncate">
                            {item.title}
                          </div>
                          <p className="font-body text-label-sm text-on-surface-variant mt-0.5 leading-snug">
                            {item.message}
                          </p>
                          {item.timestamp && (
                            <span className="font-label text-label-sm text-on-surface-variant mt-1 block">
                              {formatRelativeTime(item.timestamp)}
                            </span>
                          )}
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Help Button (Stitch b1) */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => toggleMenu('help')}
            aria-label="Help"
            aria-haspopup="true"
            aria-expanded={openMenu === 'help'}
            className="inline-flex items-center justify-center w-9 h-9 rounded border border-outline text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              help
            </span>
          </button>

          {openMenu === 'help' && (
            <div
              role="region"
              aria-label="Workspace help"
              className="absolute right-0 mt-2 w-72 bg-surface-container border border-outline rounded-md shadow-lg z-40 p-4 flex flex-col gap-2.5"
            >
              <div className="font-title text-title-md text-on-surface">BizFlow ERP Workspace</div>
              <p className="font-body text-body-md text-on-surface-variant">
                All KPIs, charts, alerts, and search results are strictly isolated to{' '}
                <span className="font-medium text-on-surface">{company?.name}</span>.
              </p>
              <div className="pt-2 border-t border-outline flex flex-col gap-1 font-label text-label-sm text-on-surface-variant">
                <span>Role: {membership?.role?.name || 'Member'}</span>
                <span>Granted Permissions: {permissions.length}</span>
                <span>Currency: {company?.currencyCode || 'USD'}</span>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div className="relative pl-2 sm:pl-3 border-l border-outline">
          <button
            type="button"
            onClick={() => toggleMenu('profile')}
            aria-label="User profile menu"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'profile'}
            className="flex items-center gap-2.5 rounded px-1.5 py-1 hover:bg-surface-container-low transition-colors duration-state-change"
          >
            <span className="w-9 h-9 rounded-full bg-primary-soft text-on-primary-soft flex items-center justify-center font-label text-label-sm shrink-0">
              {initials}
            </span>
            <div className="hidden sm:block text-left">
              <div className="font-label text-label-lg text-on-surface leading-tight max-w-[110px] lg:max-w-[140px] truncate">
                {user?.fullName || 'User'}
              </div>
              <div className="font-label text-label-sm text-on-surface-variant max-w-[110px] lg:max-w-[140px] truncate">
                {membership?.role?.name || 'Workspace Member'}
              </div>
            </div>
            <span
              className="material-symbols-outlined text-title-md text-on-surface-variant hidden sm:inline"
              aria-hidden="true"
            >
              expand_more
            </span>
          </button>

          {openMenu === 'profile' && (
            <div
              role="menu"
              aria-label="User profile options"
              className="absolute right-0 mt-2 w-64 bg-surface-container border border-outline rounded-md shadow-lg z-40 py-2"
            >
              <div className="px-4 py-2.5 border-b border-outline">
                <div className="font-label text-label-lg text-on-surface truncate">
                  {user?.fullName}
                </div>
                <div className="font-body text-label-sm text-on-surface-variant truncate">
                  {user?.email}
                </div>
                <div className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded-full bg-primary-soft text-on-primary-soft font-label text-label-sm">
                  {membership?.role?.name || 'Member'}
                </div>
              </div>

              <div className="py-1">
                <Link
                  to="/dashboard"
                  role="menuitem"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2.5 px-4 py-2 font-label text-label-lg text-on-surface hover:bg-surface-container-low"
                >
                  <span
                    className="material-symbols-outlined text-title-md text-on-surface-variant"
                    aria-hidden="true"
                  >
                    dashboard
                  </span>
                  <span>Dashboard Overview</span>
                </Link>

                {hasPermission('settings:manage') && (
                  <Link
                    to="/settings"
                    role="menuitem"
                    onClick={() => setOpenMenu(null)}
                    className="flex items-center gap-2.5 px-4 py-2 font-label text-label-lg text-on-surface hover:bg-surface-container-low"
                  >
                    <span
                      className="material-symbols-outlined text-title-md text-on-surface-variant"
                      aria-hidden="true"
                    >
                      settings
                    </span>
                    <span>Workspace Settings</span>
                  </Link>
                )}
              </div>

              <div className="pt-1 border-t border-outline">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-4 py-2 font-label text-label-lg text-danger hover:bg-danger-bg/60 text-left"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    logout
                  </span>
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
