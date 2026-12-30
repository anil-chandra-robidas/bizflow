import { Link } from 'react-router-dom';

export default function AuthLayout({ variant = 'centered', children, headerAction = null }) {
  if (variant === 'split') {
    return (
      <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-surface text-on-surface font-body">
        {/* Left Brand Panel (Desktop >= lg, matches Stitch a1) */}
        <aside className="hidden lg:flex lg:col-span-5 bg-sidebar text-on-sidebar p-12 flex-col justify-between">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                hub
              </span>
            </span>
            <div>
              <div className="font-headline text-title-lg text-on-sidebar">BizFlow</div>
              <div className="font-label text-label-sm text-on-sidebar-muted">Enterprise ERP</div>
            </div>
          </div>

          <div className="flex flex-col gap-6 max-w-md">
            <h1 className="font-headline text-headline-md text-on-sidebar">
              Simplify Business. Amplify Growth.
            </h1>
            <p className="font-body text-body-lg text-on-sidebar-muted text-pretty">
              Manage inventory, sales, purchasing, finance, and team operations from one unified
              enterprise workspace built for growing SMBs.
            </p>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-on-sidebar-muted/20">
              <div>
                <div className="font-headline text-headline-md text-on-sidebar tabular-nums">
                  99.98%
                </div>
                <div className="font-body text-body-md text-on-sidebar-muted">Platform Uptime</div>
              </div>
              <div>
                <div className="font-headline text-headline-md text-on-sidebar tabular-nums">
                  2,400+
                </div>
                <div className="font-body text-body-md text-on-sidebar-muted">
                  Active Businesses
                </div>
              </div>
            </div>
          </div>

          <p className="font-label text-label-sm text-on-sidebar-muted">
            © 2026 BizFlow Systems Inc. All rights reserved.
          </p>
        </aside>

        {/* Right Form Panel */}
        <main className="lg:col-span-7 flex flex-col items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
          {/* Compact mobile/tablet brand header */}
          <div className="lg:hidden w-full max-w-md mb-6 flex items-center justify-between">
            <Link to="/login" className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  hub
                </span>
              </span>
              <div>
                <div className="font-headline text-title-lg text-on-surface leading-tight">
                  BizFlow
                </div>
                <div className="font-label text-label-sm text-on-surface-variant">
                  Enterprise ERP
                </div>
              </div>
            </Link>
            {headerAction}
          </div>

          {children}

          <p className="lg:hidden mt-8 font-label text-label-sm text-on-surface-variant text-center">
            © 2026 BizFlow Systems Inc. All rights reserved.
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 sm:px-6 py-6 sm:py-8 bg-surface text-on-surface font-body">
      <header className="max-w-7xl w-full mx-auto flex items-center justify-between gap-4">
        <Link to="/login" className="flex items-center gap-3">
          <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              hub
            </span>
          </span>
          <span className="font-headline text-title-lg text-on-surface">BizFlow</span>
        </Link>
        {headerAction}
      </header>

      <main className="w-full mx-auto my-8 sm:my-12 flex justify-center">{children}</main>

      <footer className="max-w-7xl w-full mx-auto text-center">
        <p className="font-label text-label-sm text-on-surface-variant">
          © 2026 BizFlow Systems Inc. All rights reserved.
        </p>
      </footer>
    </div>
  );
}
