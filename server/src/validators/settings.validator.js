import { body } from 'express-validator';

export const updateCompanyValidator = [
  body('name').isString().trim().isLength({ min: 1, max: 200 }),
  body('legalName').optional({ values: 'null' }).isString().trim().isLength({ max: 200 }),
  body('taxId').optional({ values: 'null' }).isString().trim().isLength({ max: 100 }),
  body('email').optional({ values: 'null' }).isEmail().normalizeEmail(),
  body('phone').optional({ values: 'null' }).isString().trim().isLength({ max: 50 }),
  body('address').optional({ values: 'null' }).isString().trim().isLength({ max: 2000 }),
  body('currencyCode').isString().trim().isLength({ min: 3, max: 3 }).isUppercase(),
  body('defaultTaxRate').isFloat({ min: 0, max: 100 }).toFloat(),
  body('timezone').isString().trim().isLength({ min: 1, max: 100 }),
  body('fiscalYearStartMonth').isInt({ min: 1, max: 12 }).toInt(),
  body('notificationPreferences').optional().isObject(),
];

export const updateProfileValidator = [
  body('fullName').isString().trim().isLength({ min: 1, max: 150 }),
  body('phone').optional({ values: 'null' }).isString().trim().isLength({ max: 50 }),
  body('avatarUrl').optional({ values: 'null' }).isString().trim().isLength({ max: 2000 }),
];

export const changePasswordValidator = [
  body('currentPassword').isString().isLength({ min: 1 }),
  body('newPassword').isString().isLength({ min: 12, max: 72 }),
];
