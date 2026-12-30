import { body } from 'express-validator';
import { extractBearerToken } from '../middlewares/auth.middleware.js';

export const loginValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required.')
    .bail()
    .isEmail()
    .withMessage('Valid email address is required.'),
  body('password')
    .isString()
    .withMessage('Password is required.')
    .bail()
    .notEmpty()
    .withMessage('Password is required.'),
];

export const selectCompanyValidator = [
  body('companyId')
    .exists({ values: 'null' })
    .withMessage('companyId is required.')
    .bail()
    .isInt({ min: 1 })
    .withMessage('companyId must be a positive integer.')
    .toInt(),
  body('selectionToken').custom((value, { req }) => {
    const bodyToken = typeof value === 'string' ? value.trim() : '';
    const headerToken = extractBearerToken(req) || '';
    if (!bodyToken && !headerToken) {
      throw new Error('selectionToken is required.');
    }
    return true;
  }),
];

export const switchCompanyValidator = [
  body('companyId')
    .exists({ values: 'null' })
    .withMessage('companyId is required.')
    .bail()
    .isInt({ min: 1 })
    .withMessage('companyId must be a positive integer.')
    .toInt(),
];
