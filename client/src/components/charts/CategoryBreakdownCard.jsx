import { formatCompactCurrency } from '../../utils/formatters.js';
import EmptyState from '../common/EmptyState.jsx';
import { SkeletonBlock } from '../common/Skeleton.jsx';

const BAR_COLORS = ['bg-primary', 'bg-primary-hover', 'bg-success', 'bg-warning', 'bg-on-surface-variant'];

export default function CategoryBreakdownCard({
  categories = [],
  totalRevenue = 0,
  currencyCode = 'USD',
  loading = false,
}) {
  return (
    <div className="bg-surface-container border border-outline rounded-md p-6 shadow-sm flex flex-col gap-5">
      <div>
        <h2 className="font-headline text-title-lg text-on-surface">Sales by Category</h2>
        <p className="font-body text-body-md text-on-surface-variant">
          {loading
            ? 'Loading category revenue share...'
            : `Share of ${formatCompactCurrency(totalRevenue, currencyCode)} invoiced product sales`}
        </p>
      </div>

      {loading ? (
        <div className="flex flex-col gap-4">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="flex flex-col gap-2">
              <div className="flex justify-between">
                <SkeletonBlock className="h-4 w-32" />
                <SkeletonBlock className="h-4 w-20" />
              </div>
              <SkeletonBlock className="h-2 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : !categories || categories.length === 0 ? (
        <EmptyState
          icon="category"
          title="No category sales data"
          description="Category shares will appear once line items are sold."
          compact
        />
      ) : (
        <div className="flex flex-col gap-4">
          {categories.map((cat, index) => {
            const pct = Math.min(100, Math.max(0, Number(cat.percentage || 0)));
            const colorClass = BAR_COLORS[index % BAR_COLORS.length];
            return (
              <div key={cat.categoryId || cat.categoryName} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 font-body text-body-md">
                  <span className="text-on-surface truncate">{cat.categoryName}</span>
                  <span className="text-on-surface tabular-nums font-medium shrink-0">
                    {formatCompactCurrency(cat.revenue, currencyCode)} ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-container-low overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-surface-enter ${colorClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
