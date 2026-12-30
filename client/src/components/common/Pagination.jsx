function buildPageNumbers(currentPage, totalPages) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
  return Array.from(pages)
    .filter((p) => p >= 1 && p <= totalPages)
    .sort((a, b) => a - b);
}

export default function Pagination({
  page = 1,
  totalPages = 1,
  total = 0,
  limit = 10,
  onPageChange,
  itemLabel = 'items',
}) {
  if (total <= 0 && totalPages <= 1) return null;

  const safeTotalPages = Math.max(1, Number(totalPages || 1));
  const safePage = Math.min(Math.max(1, Number(page || 1)), safeTotalPages);
  const start = total > 0 ? (safePage - 1) * limit + 1 : 0;
  const end = Math.min(total, safePage * limit);
  const pages = buildPageNumbers(safePage, safeTotalPages);

  return (
    <div className="px-4 py-3 border-t border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <span className="font-body text-body-md text-on-surface-variant tabular-nums">
        Page {safePage} of {safeTotalPages}
        {total > 0 ? ` · Showing ${start}–${end} of ${total} ${itemLabel}` : ''}
      </span>

      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          onClick={() => onPageChange?.(safePage - 1)}
          disabled={safePage <= 1}
          className="px-3 py-1.5 rounded border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-surface-container-low disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Previous
        </button>

        {pages.map((p, index) => {
          const prev = pages[index - 1];
          const showEllipsis = prev && p - prev > 1;
          const isCurrent = p === safePage;

          return (
            <span key={p} className="inline-flex items-center gap-1.5">
              {showEllipsis && (
                <span className="px-1.5 font-label text-label-sm text-on-surface-variant">
                  …
                </span>
              )}
              <button
                type="button"
                onClick={() => onPageChange?.(p)}
                aria-current={isCurrent ? 'page' : undefined}
                className={
                  isCurrent
                    ? 'px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm tabular-nums'
                    : 'px-3 py-1.5 rounded border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-surface-container-low tabular-nums'
                }
              >
                {p}
              </button>
            </span>
          );
        })}

        <button
          type="button"
          onClick={() => onPageChange?.(safePage + 1)}
          disabled={safePage >= safeTotalPages}
          className="px-3 py-1.5 rounded border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-surface-container-low disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    </div>
  );
}
