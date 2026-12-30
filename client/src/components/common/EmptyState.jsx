export default function EmptyState({
  icon = 'inbox',
  title = 'No records found',
  description = 'There is no data to display for the selected criteria.',
  action = null,
  compact = false,
}) {
  return (
    <div
      className={[
        'flex flex-col items-center justify-center text-center',
        compact ? 'py-8 px-4 gap-2' : 'py-12 px-6 gap-3',
      ].join(' ')}
    >
      <span className="w-11 h-11 rounded-full bg-surface-container-low text-on-surface-variant flex items-center justify-center">
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          {icon}
        </span>
      </span>
      <div className="flex flex-col gap-1 max-w-sm">
        <h3 className="font-title text-title-md text-on-surface">{title}</h3>
        <p className="font-body text-body-md text-on-surface-variant">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
