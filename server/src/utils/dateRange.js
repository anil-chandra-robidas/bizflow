import { AppError } from './AppError.js';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const VALID_RANGES = new Set(['7d', '30d', '90d', '6m', '1y', 'all', 'custom']);

function toIsoDate(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseIsoDateStrict(value, fieldName) {
  if (!ISO_DATE_REGEX.test(value)) {
    throw new AppError(`${fieldName} must be in YYYY-MM-DD format.`, 400);
  }
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new AppError(`${fieldName} is not a valid calendar date.`, 400);
  }
  return parsed;
}

function shiftUtcDays(date, deltaDays) {
  const d = new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d;
}

function shiftUtcMonths(date, deltaMonths) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + deltaMonths, 1));
  return d;
}

/**
 * Resolve query parameters (range, startDate, endDate) into concrete SQL bounds,
 * comparison period bounds, and chart series boundaries.
 */
export function resolveDateRange({ range = '6m', startDate, endDate } = {}) {
  const normalizedRange = VALID_RANGES.has(range) ? range : '6m';
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  let resolvedStart = null;
  let resolvedEnd = toIsoDate(todayUtc);
  let previousStart = null;
  let previousEnd = null;
  let chartStart = null;
  let chartEnd = resolvedEnd;
  let salesGranularity = 'month';

  if (normalizedRange === 'custom') {
    if (!startDate || !endDate) {
      throw new AppError('startDate and endDate are required for custom range.', 400);
    }
    const startObj = parseIsoDateStrict(startDate, 'startDate');
    const endObj = parseIsoDateStrict(endDate, 'endDate');
    if (startObj.getTime() > endObj.getTime()) {
      throw new AppError('startDate must be before or equal to endDate.', 400);
    }

    const spanDays = Math.max(
      1,
      Math.round((endObj.getTime() - startObj.getTime()) / (24 * 60 * 60 * 1000)) + 1,
    );
    if (spanDays > 730) {
      throw new AppError('Custom date range cannot exceed 730 days.', 400);
    }

    resolvedStart = toIsoDate(startObj);
    resolvedEnd = toIsoDate(endObj);
    previousEnd = toIsoDate(shiftUtcDays(startObj, -1));
    previousStart = toIsoDate(shiftUtcDays(startObj, -spanDays));
    chartStart = resolvedStart;
    chartEnd = resolvedEnd;
    salesGranularity = spanDays <= 45 ? 'day' : 'month';
  } else if (normalizedRange === '7d') {
    const startObj = shiftUtcDays(todayUtc, -6);
    resolvedStart = toIsoDate(startObj);
    previousEnd = toIsoDate(shiftUtcDays(startObj, -1));
    previousStart = toIsoDate(shiftUtcDays(startObj, -7));
    chartStart = toIsoDate(shiftUtcMonths(todayUtc, -5));
    salesGranularity = 'day';
  } else if (normalizedRange === '30d') {
    const startObj = shiftUtcDays(todayUtc, -29);
    resolvedStart = toIsoDate(startObj);
    previousEnd = toIsoDate(shiftUtcDays(startObj, -1));
    previousStart = toIsoDate(shiftUtcDays(startObj, -30));
    chartStart = toIsoDate(shiftUtcMonths(todayUtc, -5));
    salesGranularity = 'day';
  } else if (normalizedRange === '90d') {
    const startObj = shiftUtcDays(todayUtc, -89);
    resolvedStart = toIsoDate(startObj);
    previousEnd = toIsoDate(shiftUtcDays(startObj, -1));
    previousStart = toIsoDate(shiftUtcDays(startObj, -90));
    chartStart = toIsoDate(shiftUtcMonths(todayUtc, -5));
    salesGranularity = 'month';
  } else if (normalizedRange === '6m') {
    const startObj = shiftUtcMonths(todayUtc, -5);
    resolvedStart = toIsoDate(startObj);
    previousEnd = toIsoDate(shiftUtcDays(startObj, -1));
    previousStart = toIsoDate(shiftUtcMonths(startObj, -6));
    chartStart = resolvedStart;
    salesGranularity = 'month';
  } else if (normalizedRange === '1y') {
    const startObj = shiftUtcMonths(todayUtc, -11);
    resolvedStart = toIsoDate(startObj);
    previousEnd = toIsoDate(shiftUtcDays(startObj, -1));
    previousStart = toIsoDate(shiftUtcMonths(startObj, -12));
    chartStart = resolvedStart;
    salesGranularity = 'month';
  } else if (normalizedRange === 'all') {
    resolvedStart = null;
    resolvedEnd = null;
    chartStart = toIsoDate(shiftUtcMonths(todayUtc, -5));
    chartEnd = toIsoDate(todayUtc);
    salesGranularity = 'month';
  }

  return {
    range: normalizedRange,
    startDate: resolvedStart,
    endDate: resolvedEnd,
    previousStartDate: previousStart,
    previousEndDate: previousEnd,
    chartStartDate: chartStart,
    chartEndDate: chartEnd,
    salesGranularity,
  };
}
