import { body, param, query } from 'express-validator';

export const departmentIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Department id must be positive.').toInt(),
];

export const listDepartmentsValidator = [
  query('search').optional().isString().trim().isLength({ max: 100 }),
  query('status').optional().isIn(['all', 'active', 'inactive']),
  query('sortBy').optional().isIn(['name', 'code', 'status', 'createdAt', 'headcount']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 200 }).toInt(),
];

const nullableText = (field, maxLength) =>
  body(field)
    .optional({ values: 'null' })
    .isString()
    .trim()
    .isLength({ max: maxLength });

export const departmentCreateValidator = [
  body('name').isString().trim().isLength({ min: 1, max: 120 }),
  nullableText('code', 50),
  nullableText('description', 2000),
  nullableText('location', 150),
  body('status').optional().isIn(['active', 'inactive']),
];

export const departmentUpdateValidator = [
  ...departmentIdParamValidator,
  body('name').isString().trim().isLength({ min: 1, max: 120 }),
  nullableText('code', 50),
  nullableText('description', 2000),
  nullableText('location', 150),
  body('managerEmployeeId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('status').isIn(['active', 'inactive']),
];
