export default function LoadingSpinner({ label = 'Loading...', size = 'md' }) {
  const sizeClass = size === 'sm' ? 'w-5 h-5' : 'w-8 h-8';
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 py-8 px-4">
      <span
        className={`${sizeClass} rounded-full border-2 border-primary border-t-transparent animate-spin`}
        aria-hidden="true"
      />
      {label && <span className="font-body text-body-md text-on-surface-variant">{label}</span>}
    </div>
  );
}
