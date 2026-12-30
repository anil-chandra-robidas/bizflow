import { body, param, query } from 'express-validator';

const SAFE_IMAGE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

function isValidImageUrlOrDataUri(value) {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (SAFE_IMAGE_DATA_URL_REGEX.test(trimmed)) {
    return trimmed.length <= 950000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const productIdParamValidator = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('Product id must be a positive integer.')
    .toInt(),
];

export const listProductsValidator = [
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
  query('status')
    .optional()
    .isString()
    .trim()
    .isIn(['active', 'inactive', 'discontinued', 'all'])
    .withMessage('status must be one of: active, inactive, discontinued, all.'),
  query('stockStatus')
    .optional()
    .isString()
    .trim()
    .isIn(['in_stock', 'low_stock', 'out_of_stock', 'all'])
    .withMessage('stockStatus must be one of: in_stock, low_stock, out_of_stock, all.'),
  query('sortBy')
    .optional()
    .isString()
    .trim()
    .isIn([
      'name',
      'sku',
      'category',
      'purchasePrice',
      'sellingPrice',
      'stockQuantity',
      'createdAt',
    ])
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

const sharedProductRules = [
  body('name')
    .exists({ values: 'falsy' })
    .withMessage('Product name is required.')
    .isString()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Product name must be between 1 and 200 characters.'),
  body('sku')
    .exists({ values: 'falsy' })
    .withMessage('SKU is required.')
    .isString()
    .trim()
    .isLength({ min: 1, max: 80 })
    .withMessage('SKU must be between 1 and 80 characters.')
    .matches(/^[A-Za-z0-9._-]+$/)
    .withMessage('SKU may only contain letters, numbers, dots, underscores, and hyphens.'),
  body('categoryId')
    .optional({ values: 'null' })
    .custom((value) => {
      if (value === null || value === '' || value === undefined) return true;
      if (typeof value === 'boolean') return false;
      const num = Number(value);
      return Number.isInteger(num) && num > 0;
    })
    .withMessage('categoryId must be a valid positive integer or null.'),
  body('description')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Description must be text.')
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description cannot exceed 2000 characters.'),
  body('unit')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ min: 1, max: 30 })
    .withMessage('Unit must be between 1 and 30 characters.'),
  body('purchasePrice')
    .exists({ values: 'null' })
    .withMessage('Purchase price is required.')
    .isFloat({ min: 0, max: 999999999.99 })
    .withMessage('Purchase price must be a non-negative number.')
    .toFloat(),
  body('sellingPrice')
    .exists({ values: 'null' })
    .withMessage('Selling price is required.')
    .isFloat({ min: 0, max: 999999999.99 })
    .withMessage('Selling price must be a non-negative number.')
    .toFloat(),
  body('minStockLevel')
    .optional({ values: 'null' })
    .isInt({ min: 0, max: 10000000 })
    .withMessage('Minimum stock level must be a non-negative integer.')
    .toInt(),
  body('imageUrl')
    .optional({ values: 'null' })
    .custom(isValidImageUrlOrDataUri)
    .withMessage('Image must be a valid HTTP(S) URL or PNG/JPG/WEBP image under 700KB.'),
  body('status')
    .optional()
    .isString()
    .trim()
    .isIn(['active', 'inactive', 'discontinued'])
    .withMessage('status must be active, inactive, or discontinued.'),
];

export const createProductValidator = [
  ...sharedProductRules,
  body('stockQuantity')
    .optional({ values: 'null' })
    .isInt({ min: 0, max: 10000000 })
    .withMessage('Initial stock quantity must be a non-negative integer.')
    .toInt(),
  body('warehouseLocation')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ min: 1, max: 150 })
    .withMessage('Warehouse location must be between 1 and 150 characters.'),
];

export const updateProductValidator = [
  ...productIdParamValidator,
  ...sharedProductRules,
  body('stockQuantity')
    .optional({ values: 'null' })
    .isInt({ min: 0, max: 10000000 })
    .withMessage('Stock quantity must be a non-negative integer.')
    .toInt(),
];
