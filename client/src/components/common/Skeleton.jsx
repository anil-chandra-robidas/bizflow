export function SkeletonBlock({ className = '' }) {
  return (
    <div
      className={`animate-pulse rounded bg-surface-container-low ${className}`}
      aria-hidden="true"
    />
  );
}

export function ChartSkeleton({ heightClass = 'h-60' }) {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading chart">
      <div className="flex items-end justify-between gap-3 pt-4 border-b border-outline pb-3 h-52">
        {[58, 72, 64, 86, 92, 78].map((pct, index) => (
          <div key={index} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
            <div className="flex items-end gap-1.5 w-full justify-center h-40">
              <div
                className="w-4 sm:w-5 rounded-t bg-surface-container-low animate-pulse"
                style={{ height: `${pct}%` }}
              />
              <div
                className="w-4 sm:w-5 rounded-t bg-outline/70 animate-pulse"
                style={{ height: `${Math.max(20, pct - 35)}%` }}
              />
            </div>
            <SkeletonBlock className="h-3 w-8" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading analytics chart...</span>
    </div>
  );
}

export function TableSkeleton({ rows = 4, columns = 4 }) {
  return (
    <div className="divide-y divide-outline" aria-busy="true" aria-label="Loading table">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="px-4 py-3.5 flex items-center gap-4">
          {Array.from({ length: columns }).map((__, colIndex) => (
            <SkeletonBlock
              key={colIndex}
              className={`h-4 ${colIndex === 0 ? 'w-28' : 'flex-1'}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function FeedSkeleton({ rows = 4 }) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading activity feed">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-start gap-3 py-2 border-b border-outline last:border-b-0">
          <SkeletonBlock className="w-8 h-8 rounded-full shrink-0" />
          <div className="flex-1 flex flex-col gap-1.5">
            <SkeletonBlock className="h-4 w-3/4" />
            <SkeletonBlock className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
