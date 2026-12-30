import { SkeletonBlock } from './Skeleton.jsx';

const TREND_CLASSES = {
  success: 'text-success-text',
  warning: 'text-warning-text',
  danger: 'text-danger',
  primary: 'text-primary',
  neutral: 'text-on-surface-variant',
};

const ICON_COLOR_CLASSES = {
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-on-surface-variant',
};

export default function StatCard({
  label,
  value,
  subtext = null,
  icon = null,
  iconTone = 'primary',
  trendTone = 'neutral',
  loading = false,
}) {
  if (loading) {
    return (
      <article className="bg-surface-container border border-outline rounded-md p-4 shadow-sm flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <SkeletonBlock className="h-3.5 w-24" />
          <SkeletonBlock className="h-5 w-5 rounded" />
        </div>
        <SkeletonBlock className="h-7 w-28" />
        <SkeletonBlock className="h-3.5 w-20" />
      </article>
    );
  }

  return (
    <article className="bg-surface-container border border-outline rounded-md p-4 shadow-sm flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-label-sm text-on-surface-variant truncate">{label}</span>
        {icon && (
          <span
            className={`material-symbols-outlined text-title-md shrink-0 ${
              ICON_COLOR_CLASSES[iconTone] || ICON_COLOR_CLASSES.primary
            }`}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>
      <div className="font-headline text-headline-md text-on-surface tabular-nums truncate">
        {value}
      </div>
      {subtext && (
        <span
          className={`font-label text-label-sm truncate ${
            TREND_CLASSES[trendTone] || TREND_CLASSES.neutral
          }`}
        >
          {subtext}
        </span>
      )}
    </article>
  );
}
