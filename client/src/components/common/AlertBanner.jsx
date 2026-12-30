const ALERT_STYLES = {
  error: {
    container: 'bg-danger-bg border-danger/30 text-danger',
    icon: 'error',
  },
  success: {
    container: 'bg-success-bg border-success/30 text-success-text',
    icon: 'check_circle',
  },
  warning: {
    container: 'bg-warning-bg border-warning/30 text-warning-text',
    icon: 'warning',
  },
  info: {
    container: 'bg-primary-soft border-primary/25 text-on-primary-soft',
    icon: 'info',
  },
};

export default function AlertBanner({ variant = 'error', message, className = '' }) {
  if (!message) return null;

  const style = ALERT_STYLES[variant] || ALERT_STYLES.error;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={[
        'rounded border px-3.5 py-2.5 flex items-start gap-2.5',
        style.container,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="material-symbols-outlined text-title-md mt-0.5 shrink-0" aria-hidden="true">
        {style.icon}
      </span>
      <span className="font-body text-body-md leading-snug">{message}</span>
    </div>
  );
}
