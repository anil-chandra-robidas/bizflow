import { useRef, useState } from 'react';

const MAX_BYTES = 500 * 1024; // Keep data URL safely within 1MB JSON payload limit
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);

export default function FileDropzone({
  value = '',
  onChange,
  label = 'Upload product photo',
  helperText = 'PNG, JPG, or WEBP up to 500KB',
}) {
  const inputRef = useRef(null);
  const [error, setError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  function processFile(file) {
    if (!file) return;
    setError(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Unsupported format. Please upload a PNG, JPG, or WEBP image.');
      return;
    }

    if (file.size > MAX_BYTES) {
      setError('Image exceeds 500KB limit. Please choose a smaller image or paste an image URL.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange?.(reader.result);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected image file.');
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="flex flex-col gap-3">
      {value ? (
        <div className="relative rounded-md border border-outline bg-surface p-3 flex flex-col items-center gap-3">
          <img
            src={value}
            alt="Product preview"
            className="w-full h-44 object-contain rounded bg-surface-container"
          />
          <div className="flex items-center justify-between w-full gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="font-label text-label-sm text-primary hover:underline"
            >
              Replace Image
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                onChange?.('');
              }}
              className="font-label text-label-sm text-danger hover:underline"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer?.files?.[0];
            processFile(file);
          }}
          className={[
            'border-2 border-dashed rounded-md p-8 flex flex-col items-center justify-center text-center gap-2 transition-colors duration-state-change w-full',
            isDragging
              ? 'border-primary bg-primary-soft/50'
              : 'border-outline bg-surface hover:border-primary/60',
          ].join(' ')}
        >
          <span
            className="material-symbols-outlined text-headline-lg text-on-surface-variant"
            aria-hidden="true"
          >
            cloud_upload
          </span>
          <span className="font-label text-label-lg text-on-surface">{label}</span>
          <span className="font-label text-label-sm text-on-surface-variant">{helperText}</span>
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          processFile(file);
          e.target.value = '';
        }}
      />

      <div className="flex flex-col gap-1">
        <label
          htmlFor="product-image-url"
          className="font-label text-label-sm text-on-surface-variant"
        >
          Or paste image URL
        </label>
        <input
          id="product-image-url"
          type="url"
          value={value && !value.startsWith('data:') ? value : ''}
          onChange={(e) => {
            setError(null);
            onChange?.(e.target.value);
          }}
          placeholder="https://example.com/product.jpg"
          className="w-full rounded bg-surface border border-outline text-on-surface px-3 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
        />
      </div>

      {error && (
        <p className="font-body text-label-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
