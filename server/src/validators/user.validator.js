import { body, param, query } from 'express-validator';

export const userIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Membership id must be positive.').toInt(),
];

export const listCompanyUsersValidator = [
  query('search').optional().isString().trim().isLength({ max: 100 }),
  query('status').optional().isIn(['all', 'members', 'active', 'suspended', 'invited']),
  query('roleId').optional().isInt({ min: 1 }).toInt(),
  query('sortBy').optional().isIn(['name', 'email', 'role', 'status', 'joinedAt']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 200 }).toInt(),
];

export const updateUserRoleValidator = [
  ...userIdParamValidator,
  body('roleId').isInt({ min: 1 }).withMessage('Role id must be positive.').toInt(),
];

export const updateUserStatusValidator = [
  ...userIdParamValidator,
  body('status').isIn(['active', 'suspended']),
];
