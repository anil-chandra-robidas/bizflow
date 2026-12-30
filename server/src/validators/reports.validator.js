import { query } from 'express-validator';

const ranges = ['7d', '30d', '90d', '6m', '1y', 'all', 'custom'];
const paymentMethods = ['cash', 'card', 'bank_transfer', 'check', 'online'];
const orderStatuses = ['draft', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled'];
const purchaseStatuses = ['draft', 'ordered', 'partial_received', 'received', 'cancelled'];
const paymentStatuses = ['pending', 'partial', 'paid', 'overdue', 'refunded'];
const financeStatuses = ['pending', 'received', 'paid', 'cancelled'];
const movementTypes = [
  'opening_stock',
  'purchase_in',
  'sale_out',
  'sale_return',
  'adjustment_in',
  'adjustment_out',
  'damage_out',
];

export const reportQueryValidator = [
  query('range')
    .optional()
    .isIn(ranges)
    .withMessage(`range must be one of: ${ranges.join(', ')}.`),
  query('startDate')
    .optional()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('startDate must be a YYYY-MM-DD date.'),
  query('endDate')
    .optional()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('endDate must be a YYYY-MM-DD date.'),
  query('range').custom((range, { req }) => {
    const hasDates = Boolean(req.query.startDate || req.query.endDate);
    if (range === 'custom' && (!req.query.startDate || !req.query.endDate)) {
      throw new Error('Both startDate and endDate are required for a custom range.');
    }
    if (range !== 'custom' && hasDates) {
      throw new Error('startDate and endDate can only be used with range=custom.');
    }
    return true;
  }),
  query('page').optional().isInt({ min: 1, max: 1000000 }).withMessage('page must be between 1 and 1000000.').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100.').toInt(),
  query('search').optional().isString().trim().isLength({ max: 100 }),
  query('customer').optional().isString().trim().isLength({ max: 100 }),
  query('supplier').optional().isString().trim().isLength({ max: 100 }),
  query('product').optional().isString().trim().isLength({ max: 100 }),
  query('orderStatus').optional().isIn(orderStatuses),
  query('purchaseStatus').optional().isIn(purchaseStatuses),
  query('paymentStatus').optional().isIn(paymentStatuses),
  query('entryStatus').optional().isIn(financeStatuses),
  query('paymentMethod').optional().isIn(paymentMethods),
  query('category').optional().isString().trim().isLength({ max: 80 }),
  query('categoryId').optional().isInt({ min: 1 }).toInt(),
  query('productId').optional().isInt({ min: 1 }).toInt(),
  query('movementType').optional().isIn(movementTypes),
];
