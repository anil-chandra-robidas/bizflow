import { useState } from 'react';

export default function PasswordInput({
  id,
  value,
  onChange,
  placeholder = '',
  autoComplete = 'current-password',
  required = false,
  hasError = false,
  disabled = false,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative flex items-center">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        className={[
          'w-full rounded bg-surface-container border text-on-surface placeholder-on-surface-variant pl-3.5 pr-11 py-2.5 font-body text-body-md focus:ring-1 disabled:bg-surface-container-low disabled:cursor-not-allowed',
          hasError
            ? 'border-danger focus:border-danger focus:ring-danger'
            : 'border-outline focus:border-primary focus:ring-primary',
        ].join(' ')}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute right-3 text-on-surface-variant hover:text-on-surface focus:outline-none"
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          {visible ? 'visibility_off' : 'visibility'}
        </span>
      </button>
    </div>
  );
}
