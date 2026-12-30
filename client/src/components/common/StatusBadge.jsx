const STATUS_STYLES = {
  paid: {
    classes: 'bg-success-bg text-success-text',
    label: 'Paid',
  },
  received: {
    classes: 'bg-success-bg text-success-text',
    label: 'Received',
  },
  completed: {
    classes: 'bg-success-bg text-success-text',
    label: 'Completed',
  },
  active: {
    classes: 'bg-success-bg text-success-text',
    label: 'Active',
  },
  inactive: {
    classes: 'bg-surface-container-low text-on-surface-variant',
    label: 'Inactive',
  },
  discontinued: {
    classes: 'bg-surface-container border border-danger/40 text-danger',
    label: 'Discontinued',
  },
  in_stock: {
    classes: 'bg-success-bg text-success-text',
    label: 'In Stock',
  },
  opening_stock: {
    classes: 'bg-primary-soft text-on-primary-soft',
    label: 'Opening Stock',
  },
  purchase_in: {
    classes: 'bg-success-bg text-success-text',
    label: 'Purchase In',
  },
  sale_out: {
    classes: 'bg-warning-bg text-warning-text',
    label: 'Sale Out',
  },
  sale_return: {
    classes: 'bg-success-bg text-success-text',
    label: 'Sale Return',
  },
  adjustment_in: {
    classes: 'bg-success-bg text-success-text',
    label: 'Adjustment In',
  },
  adjustment_out: {
    classes: 'bg-warning-bg text-warning-text',
    label: 'Adjustment Out',
  },
  damage_out: {
    classes: 'bg-surface-container border border-danger/40 text-danger',
    label: 'Damage Out',
  },
  credit: {
    classes: 'bg-success-bg text-success-text',
    label: 'Credit',
  },
  partial: {
    classes: 'bg-warning-bg text-warning-text',
    label: 'Partial',
  },
  pending: {
    classes: 'bg-warning-bg text-warning-text',
    label: 'Pending',
  },
  ordered: {
    classes: 'bg-primary-soft text-on-primary-soft',
    label: 'Ordered',
  },
  low_stock: {
    classes: 'bg-warning-bg text-warning-text',
    label: 'Low Stock',
  },
  on_leave: {
    classes: 'bg-warning-bg text-warning-text',
    label: 'On Leave',
  },
  overdue: {
    classes: 'bg-surface-container border border-danger/40 text-danger',
    label: 'Overdue',
  },
  out_of_stock: {
    classes: 'bg-surface-container border border-danger/40 text-danger',
    label: 'Out of Stock',
  },
  debit: {
    classes: 'bg-surface-container border border-danger/40 text-danger',
    label: 'Debit',
  },
  cancelled: {
    classes: 'bg-surface-container-low text-on-surface-variant',
    label: 'Cancelled',
  },
  suspended: {
    classes: 'bg-surface-container border border-danger/40 text-danger',
    label: 'Suspended',
  },
  critical: {
    classes: 'bg-surface-container border border-danger/40 text-danger',
    label: 'Critical',
  },
  info: {
    classes: 'bg-primary-soft text-on-primary-soft',
    label: 'Info',
  },
};

function formatFallbackLabel(status) {
  if (!status) return 'Unknown';
  return String(status)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export default function StatusBadge({ status, label = null, className = '' }) {
  const key = String(status || '').toLowerCase();
  const matched = STATUS_STYLES[key] || {
    classes: 'bg-surface-container-low text-on-surface-variant',
    label: formatFallbackLabel(status),
  };

  return (
    <span
      className={[
        'inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap',
        matched.classes,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {label || matched.label}
    </span>
  );
}
