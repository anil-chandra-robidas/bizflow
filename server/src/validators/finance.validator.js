import { body, param, query } from 'express-validator';

const paymentMethods = ['cash', 'card', 'bank_transfer', 'check', 'online'];

export const financeIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Finance record id must be a positive integer.').toInt(),
];

export const listFinanceValidator = [
  query('search').optional().isString().trim().isLength({ max: 100 }),
  query('category').optional().isString().trim().isLength({ max: 80 }),
  query('status').optional().isIn(['all', 'pending', 'received', 'paid', 'cancelled']),
  query('paymentMethod').optional().isIn(['all', ...paymentMethods]),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('sortBy').optional().isString(),
  query('sortOrder').optional().isIn(['asc', 'desc']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
];

export const createIncomeValidator = [
  body('category').isString().trim().isLength({ min: 1, max: 80 }),
  body('title').isString().trim().isLength({ min: 1, max: 200 }),
  body('sourceName').optional({ values: 'null' }).isString().trim().isLength({ max: 200 }),
  body('amount').isFloat({ min: 0.01 }).withMessage('Amount must be greater than zero.').toFloat(),
  body('incomeDate').optional().isISO8601(),
  body('paymentMethod').isIn(paymentMethods).withMessage('Invalid payment method.'),
  body('referenceNumber').optional({ values: 'null' }).isString().trim().isLength({ max: 120 }),
  body('status').optional().isIn(['pending', 'received', 'cancelled']),
  body('notes').optional({ values: 'null' }).isString().trim().isLength({ max: 2000 }),
];

export const createExpenseValidator = [
  body('category').isString().trim().isLength({ min: 1, max: 80 }),
  body('title').isString().trim().isLength({ min: 1, max: 200 }),
  body('vendorName').optional({ values: 'null' }).isString().trim().isLength({ max: 200 }),
  body('amount').isFloat({ min: 0.01 }).withMessage('Amount must be greater than zero.').toFloat(),
  body('expenseDate').optional().isISO8601(),
  body('paymentMethod').isIn(paymentMethods).withMessage('Invalid payment method.'),
  body('referenceNumber').optional({ values: 'null' }).isString().trim().isLength({ max: 120 }),
  body('status').optional().isIn(['pending', 'paid', 'cancelled']),
  body('notes').optional({ values: 'null' }).isString().trim().isLength({ max: 2000 }),
];
