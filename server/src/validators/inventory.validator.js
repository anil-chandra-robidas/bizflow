import { body, query } from 'express-validator';

const VALID_TXN_FILTERS = [
  'all',
  'in',
  'out',
  'adjustment',
  'opening_stock',
  'purchase_in',
  'sale_out',
  'sale_return',
  'adjustment_in',
  'adjustment_out',
  'damage_out',
];

export const inventoryOverviewValidator = [
  query('search')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('search cannot exceed 100 characters.'),
  query('categoryId')
    .optional({ values: 'falsy' })
    .isInt({ min: 1 })
    .withMessage('categoryId must be a positive integer.')
    .toInt(),
  query('lowStock')
    .optional()
    .isIn(['true', 'false', '1', '0'])
    .withMessage('lowStock must be true or false.'),
  query('stockStatus')
    .optional()
    .isString()
    .trim()
    .isIn(['all', 'in_stock', 'low_stock', 'out_of_stock'])
    .withMessage('stockStatus must be one of: all, in_stock, low_stock, out_of_stock.'),
  query('sortBy')
    .optional()
    .isString()
    .trim()
    .isIn(['name', 'sku', 'stockQuantity', 'minStockLevel', 'stockValue', 'sellingPrice'])
    .withMessage('Invalid sortBy column.'),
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
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100.')
    .toInt(),
];

export const inventoryTransactionsValidator = [
  query('productId')
    .optional({ values: 'falsy' })
    .isInt({ min: 1 })
    .withMessage('productId must be a positive integer.')
    .toInt(),
  query('search')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('search cannot exceed 100 characters.'),
  query('transactionType')
    .optional()
    .isString()
    .trim()
    .isIn(VALID_TXN_FILTERS)
    .withMessage('Invalid transactionType filter.'),
  query('startDate')
    .optional({ values: 'falsy' })
    .isISO8601({ strict: true })
    .withMessage('startDate must be a valid YYYY-MM-DD date.'),
  query('endDate')
    .optional({ values: 'falsy' })
    .isISO8601({ strict: true })
    .withMessage('endDate must be a valid YYYY-MM-DD date.'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer.')
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100.')
    .toInt(),
];

export const stockAdjustmentValidator = [
  body('productId')
    .exists({ values: 'null' })
    .withMessage('productId is required.')
    .isInt({ min: 1 })
    .withMessage('productId must be a positive integer.')
    .toInt(),
  body('adjustmentType')
    .exists({ values: 'falsy' })
    .withMessage('adjustmentType is required.')
    .isString()
    .trim()
    .isIn(['adjustment_in', 'adjustment_out', 'damage_out', 'cycle_count'])
    .withMessage(
      'adjustmentType must be one of: adjustment_in, adjustment_out, damage_out, cycle_count.',
    ),
  body('quantity')
    .if(body('adjustmentType').not().equals('cycle_count'))
    .exists({ values: 'null' })
    .withMessage('quantity is required.')
    .isInt({ min: 1, max: 10000000 })
    .withMessage('quantity must be a positive integer greater than 0.')
    .toInt(),
  body('countedQuantity')
    .if(body('adjustmentType').equals('cycle_count'))
    .exists({ values: 'null' })
    .withMessage('countedQuantity is required for cycle count audit.')
    .isInt({ min: 0, max: 10000000 })
    .withMessage('countedQuantity must be a non-negative integer.')
    .toInt(),
  body('warehouseLocation')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ min: 1, max: 150 })
    .withMessage('warehouseLocation must be between 1 and 150 characters.'),
  body('notes')
    .optional({ values: 'null' })
    .isString()
    .withMessage('notes must be text.')
    .trim()
    .isLength({ max: 1000 })
    .withMessage('notes cannot exceed 1000 characters.'),
  body('referenceCode')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ min: 1, max: 80 })
    .withMessage('referenceCode cannot exceed 80 characters.'),
];
