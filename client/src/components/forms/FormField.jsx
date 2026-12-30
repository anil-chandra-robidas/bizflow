export default function FormField({
  label,
  htmlFor,
  error = null,
  action = null,
  children,
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {(label || action) && (
        <div className="flex items-center justify-between gap-2">
          {label && (
            <label htmlFor={htmlFor} className="font-label text-label-lg text-on-surface">
              {label}
            </label>
          )}
          {action}
        </div>
      )}
      {children}
      {error && (
        <p className="font-body text-label-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
