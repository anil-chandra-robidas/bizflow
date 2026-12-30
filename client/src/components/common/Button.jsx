const VARIANT_CLASSES = {
  primary:
    'bg-primary text-on-primary hover:bg-primary-hover focus:ring-2 focus:ring-primary/30 border border-transparent',
  secondary:
    'bg-surface-container border border-outline text-on-surface hover:bg-surface-container-low focus:ring-2 focus:ring-primary/20',
  soft: 'bg-primary-soft text-on-primary-soft hover:bg-primary/15 border border-transparent',
  'danger-outline':
    'bg-surface-container border border-danger/40 text-danger hover:bg-danger-bg focus:ring-2 focus:ring-danger/20',
};

const SIZE_CLASSES = {
  md: 'px-4 py-2.5 text-label-lg',
  sm: 'px-3 py-2 text-label-sm',
};

export default function Button({
  type = 'button',
  variant = 'primary',
  size = 'md',
  icon = null,
  loading = false,
  disabled = false,
  fullWidth = false,
  className = '',
  children,
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={[
        'inline-flex items-center justify-center gap-2 rounded font-label transition-colors duration-state-change ease-state-change focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {loading ? (
        <span
          className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin"
          aria-hidden="true"
        />
      ) : icon ? (
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
    </button>
  );
}
