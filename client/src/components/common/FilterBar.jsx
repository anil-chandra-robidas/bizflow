export default function FilterBar({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
  searchAriaLabel = 'Search records',
  filters = null,
  rightSlot = null,
}) {
  return (
    <div className="bg-surface-container border border-outline rounded-md p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-3 flex-1">
        {typeof onSearchChange === 'function' && (
          <div className="relative w-full sm:w-72">
            <span
              className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-title-md pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchAriaLabel}
              className="w-full rounded bg-surface border border-outline text-on-surface placeholder-on-surface-variant pl-9 pr-3 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
        )}
        {filters}
      </div>
      {rightSlot && (
        <div className="flex items-center gap-3 shrink-0">{rightSlot}</div>
      )}
    </div>
  );
}
