import { body, param, query } from 'express-validator';

export const employeeIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Employee id must be positive.').toInt(),
];

export const listEmployeesValidator = [
  query('search').optional().isString().trim().isLength({ max: 100 }),
  query('departmentId').optional().isInt({ min: 1 }).toInt(),
  query('status').optional().isIn(['all', 'active', 'on_leave', 'inactive', 'terminated']),
  query('employmentType').optional().isIn(['all', 'full_time', 'part_time', 'contract', 'intern']),
  query('sortBy').optional().isIn(['employeeCode', 'fullName', 'department', 'designation', 'hireDate', 'status', 'createdAt']),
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

const sharedEmployeeRules = [
  body('departmentId').isInt({ min: 1 }).withMessage('Department is required.').toInt(),
  body('userId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('fullName').isString().trim().isLength({ min: 1, max: 150 }),
  body('email').isString().trim().isEmail().isLength({ max: 255 }).normalizeEmail({ gmail_remove_dots: false }),
  nullableText('phone', 50),
  body('designation').isString().trim().isLength({ min: 1, max: 120 }),
  body('employmentType').isIn(['full_time', 'part_time', 'contract', 'intern']),
  body('salary').optional({ values: 'null' }).isFloat({ min: 0 }).toFloat(),
  body('hireDate').isISO8601().toDate(),
  nullableText('location', 150),
  body('status').optional().isIn(['active', 'on_leave', 'inactive', 'terminated']),
];

export const createEmployeeValidator = [
  ...sharedEmployeeRules,
];

export const updateEmployeeValidator = [
  ...employeeIdParamValidator,
  ...sharedEmployeeRules,
];

export const statusEmployeeValidator = [
  ...employeeIdParamValidator,
  body('status').isIn(['active', 'on_leave', 'inactive', 'terminated']),
];

export const restoreEmployeeValidator = [
  ...employeeIdParamValidator,
  body('status').optional().isIn(['active', 'on_leave', 'inactive']),
];
