import { formatRelativeTime } from '../../utils/formatters.js';
import EmptyState from './EmptyState.jsx';
import { FeedSkeleton } from './Skeleton.jsx';

const ACTION_META = {
  'sale.created': { icon: 'point_of_sale', tone: 'bg-primary-soft text-primary' },
  'sale.cancelled': { icon: 'cancel', tone: 'bg-danger-bg text-danger' },
  'purchase.received': { icon: 'local_shipping', tone: 'bg-success-bg text-success-text' },
  'purchase.created': { icon: 'shopping_cart', tone: 'bg-primary-soft text-primary' },
  'inventory.adjusted': { icon: 'swap_vert', tone: 'bg-warning-bg text-warning-text' },
  'payment.recorded': { icon: 'payments', tone: 'bg-success-bg text-success-text' },
};

function getActionMeta(action) {
  const key = String(action || '').toLowerCase();
  if (ACTION_META[key]) return ACTION_META[key];
  if (key.startsWith('sale')) return { icon: 'point_of_sale', tone: 'bg-primary-soft text-primary' };
  if (key.startsWith('purchase'))
    return { icon: 'shopping_cart', tone: 'bg-primary-soft text-primary' };
  if (key.startsWith('inventory'))
    return { icon: 'warehouse', tone: 'bg-warning-bg text-warning-text' };
  return { icon: 'history', tone: 'bg-surface-container-low text-on-surface-variant' };
}

export default function ActivityFeed({
  activities = [],
  loading = false,
  emptyTitle = 'No recent activity',
  emptyDescription = 'Operational events such as sales, stock receipts, and adjustments will appear here.',
}) {
  if (loading) {
    return <FeedSkeleton rows={4} />;
  }

  if (!activities || activities.length === 0) {
    return (
      <EmptyState
        icon="history"
        title={emptyTitle}
        description={emptyDescription}
        compact
      />
    );
  }

  return (
    <ul className="divide-y divide-outline">
      {activities.map((item) => {
        const meta = getActionMeta(item.action);
        return (
          <li key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
            <span
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${meta.tone}`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {meta.icon}
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-body text-body-md text-on-surface leading-snug">
                {item.description}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-1 font-label text-label-sm text-on-surface-variant">
                <span>{item.actorName || 'System'}</span>
                <span aria-hidden="true">•</span>
                <span className="font-mono text-mono-sm">{item.action}</span>
                {item.createdAt && (
                  <>
                    <span aria-hidden="true">•</span>
                    <span>{formatRelativeTime(item.createdAt)}</span>
                  </>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
