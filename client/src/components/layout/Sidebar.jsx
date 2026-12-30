import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { SIDEBAR_NAV_ITEMS } from './navigationConfig.js';

function SidebarBrand({ onClose = null }) {
  return (
    <div className="h-[72px] px-5 flex items-center justify-between gap-3 border-b border-on-sidebar-muted/15 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            hub
          </span>
        </span>
        <div className="min-w-0">
          <div className="font-headline text-title-md text-on-sidebar leading-tight">BizFlow</div>
          <div className="font-label text-label-sm text-on-sidebar-muted truncate">
            Enterprise ERP
          </div>
        </div>
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-on-sidebar-muted hover:text-on-sidebar hover:bg-on-sidebar/10"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            close
          </span>
        </button>
      )}
    </div>
  );
}

function SidebarNav({ onNavigate = null }) {
  const { hasPermission } = useAuth();

  const visibleItems = SIDEBAR_NAV_ITEMS.filter(
    (item) => !item.permission || hasPermission(item.permission),
  );

  return (
    <nav aria-label="ERP Sidebar" className="flex-1 px-3 py-4 flex flex-col gap-1 overflow-y-auto">
      {visibleItems.map((item) => (
        <NavLink
          key={item.key}
          to={item.to}
          end={Boolean(item.exact)}
          onClick={onNavigate}
          className={({ isActive }) =>
            [
              'flex items-center gap-3 px-3 py-2.5 rounded font-label text-label-lg transition-colors duration-state-change ease-state-change',
              isActive
                ? 'bg-primary text-on-primary'
                : 'text-on-sidebar-muted hover:text-on-sidebar hover:bg-on-sidebar/5',
            ].join(' ')
          }
        >
          <span className="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">
            {item.icon}
          </span>
          <span className="truncate">{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

function SidebarFooter() {
  const { company, membership } = useAuth();
  if (!company) return null;

  return (
    <div className="px-4 py-3 border-t border-on-sidebar-muted/15 shrink-0">
      <div className="rounded bg-on-sidebar/5 px-3 py-2.5 flex flex-col gap-0.5">
        <span className="font-label text-label-sm text-on-sidebar truncate">{company.name}</span>
        <span className="font-mono text-mono-sm text-on-sidebar-muted truncate">
          {company.currencyCode || 'USD'} • {membership?.role?.name || 'Member'}
        </span>
      </div>
    </div>
  );
}

export default function Sidebar({ mobileOpen = false, onCloseMobile }) {
  const { pathname } = useLocation();

  useEffect(() => {
    onCloseMobile?.();
  }, [pathname, onCloseMobile]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onCloseMobile?.();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      {/* Fixed Dark Navy Left Sidebar (Desktop) */}
      <aside
        id="app-sidebar"
        className="hidden lg:flex w-64 shrink-0 bg-sidebar text-on-sidebar flex-col border-r border-outline/10 sticky top-0 h-screen"
      >
        <SidebarBrand />
        <SidebarNav />
        <SidebarFooter />
      </aside>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-on-surface/50 transition-opacity duration-surface-enter"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] bg-sidebar text-on-sidebar flex flex-col h-full shadow-lg">
            <SidebarBrand onClose={onCloseMobile} />
            <SidebarNav onNavigate={onCloseMobile} />
            <SidebarFooter />
          </aside>
        </div>
      )}
    </>
  );
}
