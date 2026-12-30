export default function PageHeader({ title, subtitle = null, badge = null, actions = null }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-headline text-headline-lg text-on-surface">{title}</h1>
          {badge}
        </div>
        {subtitle && (
          <p className="font-body text-body-md text-on-surface-variant mt-0.5">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3 shrink-0">{actions}</div>}
    </div>
  );
}
