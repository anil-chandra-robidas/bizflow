import { query } from 'express-validator';
import { VALID_RANGES } from '../utils/dateRange.js';

export const dashboardRangeValidator = [
  query('range')
    .optional()
    .isString()
    .trim()
    .isIn(Array.from(VALID_RANGES))
    .withMessage('range must be one of: 7d, 30d, 90d, 6m, 1y, all, custom.'),
  query('startDate')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('startDate must be a valid YYYY-MM-DD date.'),
  query('endDate')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('endDate must be a valid YYYY-MM-DD date.'),
];

export const recentActivitiesValidator = [
  query('limit')
    .optional()
    .isInt({ min: 1, max: 25 })
    .withMessage('limit must be an integer between 1 and 25.')
    .toInt(),
];

export const dashboardSearchValidator = [
  query('q')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Search query cannot exceed 100 characters.'),
];
