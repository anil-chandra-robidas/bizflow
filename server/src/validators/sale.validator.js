import { body, param, query } from 'express-validator';

export const saleIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Sale id must be a positive integer.').toInt(),
];

export const listSalesValidator = [
  query('search').optional().isString().trim().isLength({ max: 100 }),
  query('customerId').optional().isInt({ min: 1 }).toInt(),
  query('paymentStatus').optional().isIn(['all', 'pending', 'partial', 'paid', 'overdue', 'refunded']),
  query('orderStatus').optional().isIn(['all', 'draft', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled']),
  query('startDate').optional().isISO8601().toDate(),
  query('endDate').optional().isISO8601().toDate(),
  query('sortBy').optional().isIn(['invoiceNumber', 'saleDate', 'customerName', 'grandTotal', 'paidAmount', 'paymentStatus', 'orderStatus', 'createdAt']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
];

export const createSaleValidator = [
  body('customerId').isInt({ min: 1 }).withMessage('Customer id must be a positive integer.').toInt(),
  body('items').isArray({ min: 1, max: 100 }).withMessage('At least one sale item is required.'),
  body('items.*.productId').isInt({ min: 1 }).toInt(),
  body('items.*.quantity').isInt({ min: 1, max: 100000 }).toInt(),
  body('items.*.discountAmount').optional({ values: 'null' }).isFloat({ min: 0 }).toFloat(),
  body('saleDate').optional().isISO8601(),
  body('dueDate').optional({ values: 'null' }).isISO8601(),
  body('paymentTerms').optional().isIn(['net_30', 'net_15', 'due_on_receipt']),
  body('discountAmount').optional({ values: 'null' }).isFloat({ min: 0 }).toFloat(),
  body('taxRate').optional({ values: 'null' }).isFloat({ min: 0, max: 100 }).toFloat(),
  body('paidAmount').optional({ values: 'null' }).isFloat({ min: 0 }).toFloat(),
  body('paymentMethod').optional().isIn(['cash', 'card', 'bank_transfer', 'check', 'online']),
  body('orderStatus').optional().isIn(['draft', 'confirmed', 'processing', 'shipped', 'completed']),
  body('paymentReference').optional({ values: 'null' }).isString().trim().isLength({ max: 120 }),
  body('notes').optional({ values: 'null' }).isString().trim().isLength({ max: 2000 }),
];

export const updateSaleStatusValidator = [
  ...saleIdParamValidator,
  body('orderStatus').isIn(['draft', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled'])
    .withMessage('Invalid sale status.'),
];

export const recordSalePaymentValidator = [
  ...saleIdParamValidator,
  body('amount').isFloat({ min: 0.01 }).withMessage('Payment amount must be greater than zero.').toFloat(),
  body('paymentMethod').isIn(['cash', 'card', 'bank_transfer', 'check', 'online'])
    .withMessage('Invalid payment method.'),
  body('referenceNumber').optional({ values: 'null' }).isString().trim().isLength({ max: 120 }),
  body('notes').optional({ values: 'null' }).isString().trim().isLength({ max: 2000 }),
];
