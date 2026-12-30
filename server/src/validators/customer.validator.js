import { body, param, query } from 'express-validator';

export const customerIdParamValidator = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('Customer id must be a positive integer.')
    .toInt(),
];

export const listCustomersValidator = [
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
    .isIn(['all', 'active', 'inactive'])
    .withMessage('status must be all, active, or inactive.'),
  query('sortBy')
    .optional()
    .isString()
    .trim()
    .isIn(['name', 'email', 'orderCount', 'totalSpent', 'outstandingBalance', 'status', 'createdAt'])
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
    .isInt({ min: 1, max: 200 })
    .withMessage('limit must be between 1 and 200.')
    .toInt(),
];

const optionalNullableText = (field, maxLength, label) =>
  body(field)
    .optional({ values: 'null' })
    .isString()
    .withMessage(`${label} must be text.`)
    .trim()
    .isLength({ max: maxLength })
    .withMessage(`${label} cannot exceed ${maxLength} characters.`);

export const sharedCustomerRules = [
  body('name')
    .exists({ values: 'falsy' })
    .withMessage('Customer name is required.')
    .isString()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Customer name must be between 1 and 200 characters.'),
  optionalNullableText('contactPerson', 150, 'Contact person'),
  body('email')
    .optional({ values: 'null' })
    .isString()
    .trim()
    .isEmail()
    .withMessage('Email must be a valid email address.')
    .isLength({ max: 255 })
    .withMessage('Email cannot exceed 255 characters.')
    .normalizeEmail({ gmail_remove_dots: false }),
  optionalNullableText('phone', 50, 'Phone'),
  optionalNullableText('billingAddress', 1000, 'Billing address'),
  optionalNullableText('shippingAddress', 1000, 'Shipping address'),
  optionalNullableText('taxNumber', 100, 'Tax number'),
  body('paymentTerms')
    .exists({ values: 'falsy' })
    .withMessage('Payment terms are required.')
    .isString()
    .trim()
    .isIn(['net_30', 'net_15', 'due_on_receipt'])
    .withMessage('Payment terms must be net_30, net_15, or due_on_receipt.'),
  body('creditLimit')
    .optional({ values: 'null' })
    .custom((value) => {
      if (value === '' || value === null || value === undefined) return true;
      if (typeof value === 'boolean') return false;
      const number = Number(value);
      return Number.isFinite(number) && number >= 0 && number <= 999999999999.99;
    })
    .withMessage('Credit limit must be between 0 and 999999999999.99.')
    .toFloat(),
  body('status')
    .exists({ values: 'falsy' })
    .withMessage('Account status is required.')
    .isString()
    .trim()
    .isIn(['active', 'inactive'])
    .withMessage('Status must be active or inactive.'),
  optionalNullableText('notes', 2000, 'Notes'),
];

export const createCustomerValidator = [...sharedCustomerRules];

export const updateCustomerValidator = [
  ...customerIdParamValidator,
  ...sharedCustomerRules,
];
