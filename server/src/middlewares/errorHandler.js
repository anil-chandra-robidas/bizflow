import env from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const DATABASE_CONNECTION_ERROR_CODES = new Set([
  'ECONNABORTED',
  'ECONNREFUSED',
  'ECONNRESET',
  'EAI_AGAIN',
  'ENETUNREACH',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  '53300',
  '57P01',
]);

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

export function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let errors = err.errors || null;

  // Map native PostgreSQL constraint errors to clear HTTP statuses
  if (err.code === '23505') {
    statusCode = 409;
    message = 'Duplicate record violates a unique constraint.';
  } else if (err.code === '23503') {
    statusCode = 400;
    message = 'Referenced record does not exist or cannot be removed.';
  } else if (err.code === '23514' || err.code === '22P02') {
    statusCode = 400;
    message = 'Invalid data value or constraint violation.';
  } else if (err.code === '42P01' || err.code === '42703' || err.code === '3F000') {
    statusCode = 503;
    message = 'The database schema is incomplete. Apply pending BizFlow migrations and try again.';
  } else if (
    DATABASE_CONNECTION_ERROR_CODES.has(err.code) ||
    (typeof err.code === 'string' && err.code.startsWith('08'))
  ) {
    statusCode = 503;
    message = 'The database is temporarily unavailable. Please try again shortly.';
  } else if (err.code === '28P01' || err.code === '3D000') {
    statusCode = 503;
    message = 'Database configuration is invalid. Please contact your system administrator.';
  }

  if (statusCode >= 500 && env.nodeEnv !== 'test') {
    console.error('[Server Error]', err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(errors ? { errors } : {}),
    ...(env.nodeEnv === 'development' && statusCode >= 500 ? { stack: err.stack } : {}),
  });
}
