import { Layers } from 'lucide-react';

export default function FoundationLayout({ children }) {
  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      <header className="h-[72px] bg-sidebar text-on-sidebar px-6 flex items-center justify-between border-b border-outline/10">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </span>
          <div>
            <div className="font-headline text-title-md leading-tight">BizFlow</div>
            <div className="font-label text-label-sm text-on-sidebar-muted">Enterprise ERP</div>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-primary/20 text-on-sidebar font-label text-label-sm">
          Phase 2 Foundation
        </span>
      </header>
      <main className="flex-1 p-6 max-w-4xl w-full mx-auto">{children}</main>
    </div>
  );
}
