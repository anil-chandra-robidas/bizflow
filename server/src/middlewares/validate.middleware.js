import { validationResult } from 'express-validator';
import { AppError } from '../utils/AppError.js';

/**
 * Enforce express-validator rules and normalize errors into a 400 AppError.
 */
export function validateRequest(req, _res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return next();
  }

  const formattedErrors = result.array({ onlyFirstError: true }).map((err) => ({
    field: err.path || err.param || 'unknown',
    message: err.msg,
  }));

  return next(new AppError('Validation failed.', 400, formattedErrors));
}
