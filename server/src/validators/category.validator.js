import { body, param, query } from 'express-validator';

export const categoryIdParamValidator = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('Category id must be a positive integer.')
    .toInt(),
];

export const listCategoriesValidator = [
  query('search')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('search cannot exceed 100 characters.'),
  query('status')
    .optional()
    .isString()
    .trim()
    .isIn(['active', 'inactive', 'all'])
    .withMessage('status must be one of: active, inactive, all.'),
  query('sortBy')
    .optional()
    .isString()
    .trim()
    .isIn(['name', 'code', 'productCount', 'status', 'createdAt'])
    .withMessage('sortBy must be one of: name, code, productCount, status, createdAt.'),
  query('sortOrder')
    .optional()
    .isString()
    .trim()
    .isIn(['asc', 'desc'])
    .withMessage('sortOrder must be asc or desc.'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer.')
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 200 })
    .withMessage('limit must be between 1 and 200.')
    .toInt(),
];

const categoryBodyRules = [
  body('name')
    .exists({ values: 'falsy' })
    .withMessage('Category name is required.')
    .isString()
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage('Category name must be between 1 and 120 characters.'),
  body('code')
    .exists({ values: 'falsy' })
    .withMessage('Category code is required.')
    .isString()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Category code must be between 1 and 50 characters.')
    .matches(/^[A-Za-z0-9_-]+$/)
    .withMessage('Category code may only contain letters, numbers, hyphens, and underscores.'),
  body('description')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Description must be text.')
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters.'),
  body('status')
    .optional()
    .isString()
    .trim()
    .isIn(['active', 'inactive'])
    .withMessage('Status must be active or inactive.'),
];

export const createCategoryValidator = [...categoryBodyRules];

export const updateCategoryValidator = [...categoryIdParamValidator, ...categoryBodyRules];
