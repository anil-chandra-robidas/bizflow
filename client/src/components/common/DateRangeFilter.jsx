import { useState } from 'react';
import Button from './Button.jsx';

const RANGE_OPTIONS = [
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: '6m', label: 'Last 6 Months' },
  { value: '1y', label: 'Last 12 Months' },
  { value: 'all', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
];

export default function DateRangeFilter({
  range = '6m',
  startDate = '',
  endDate = '',
  onChange,
  disabled = false,
}) {
  const [customStart, setCustomStart] = useState(startDate || '');
  const [customEnd, setCustomEnd] = useState(endDate || '');
  const [validationError, setValidationError] = useState('');

  function handlePresetChange(event) {
    const nextRange = event.target.value;
    setValidationError('');
    if (nextRange !== 'custom') {
      onChange?.({ range: nextRange, startDate: '', endDate: '' });
    } else {
      onChange?.({ range: 'custom', startDate: customStart, endDate: customEnd, pendingApply: true });
    }
  }

  function handleApplyCustom(event) {
    event.preventDefault();
    if (!customStart || !customEnd) {
      setValidationError('Select both start and end dates.');
      return;
    }
    if (customStart > customEnd) {
      setValidationError('Start date must be on or before end date.');
      return;
    }
    setValidationError('');
    onChange?.({ range: 'custom', startDate: customStart, endDate: customEnd });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <form
        onSubmit={handleApplyCustom}
        className="flex flex-wrap items-center gap-2"
        aria-label="Dashboard date range filter"
      >
        <div className="relative flex items-center">
          <span
            className="material-symbols-outlined text-title-md text-on-surface-variant absolute left-3 pointer-events-none"
            aria-hidden="true"
          >
            calendar_today
          </span>
          <select
            aria-label="Select date range"
            value={range}
            disabled={disabled}
            onChange={handlePresetChange}
            className="rounded bg-surface-container border border-outline text-on-surface font-label text-label-lg pl-9 pr-8 py-2 focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
          >
            {RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {range === 'custom' && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Start date"
              value={customStart}
              disabled={disabled}
              onChange={(e) => {
                setCustomStart(e.target.value);
                if (validationError) setValidationError('');
              }}
              className="rounded bg-surface-container border border-outline text-on-surface font-body text-body-md px-3 py-2 focus:border-primary focus:ring-1 focus:ring-primary"
            />
            <span className="font-body text-body-md text-on-surface-variant">to</span>
            <input
              type="date"
              aria-label="End date"
              value={customEnd}
              disabled={disabled}
              onChange={(e) => {
                setCustomEnd(e.target.value);
                if (validationError) setValidationError('');
              }}
              className="rounded bg-surface-container border border-outline text-on-surface font-body text-body-md px-3 py-2 focus:border-primary focus:ring-1 focus:ring-primary"
            />
            <Button type="submit" variant="secondary" size="sm" disabled={disabled}>
              Apply
            </Button>
          </div>
        )}
      </form>
      {validationError && (
        <p role="alert" className="font-label text-label-sm text-danger">
          {validationError}
        </p>
      )}
    </div>
  );
}
