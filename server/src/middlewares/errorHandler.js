import env from '../config/env.js';
import { AppError } from '../utils/AppError.js';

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
