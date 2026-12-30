import { body, param } from 'express-validator';

export const roleIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Role id must be positive.').toInt(),
];

export const createRoleValidator = [
  body('name').isString().trim().isLength({ min: 1, max: 100 }),
  body('description').optional({ values: 'null' }).isString().trim().isLength({ max: 1000 }),
  body('permissionCodes').optional().isArray({ max: 200 }),
  body('permissionCodes.*').optional().isString().trim().isLength({ min: 1, max: 100 }),
];

export const updateRoleValidator = [
  ...roleIdParamValidator,
  body().custom((value) => {
    if (
      !value
      || (
        !Object.hasOwn(value, 'name')
        && !Object.hasOwn(value, 'description')
        && !Object.hasOwn(value, 'permissionCodes')
      )
    ) {
      throw new Error('Provide a role name or description to update.');
    }
    return true;
  }),
  body('name').optional().isString().trim().isLength({ min: 1, max: 100 }),
  body('description').optional({ values: 'null' }).isString().trim().isLength({ max: 1000 }),
  body('permissionCodes').optional().isArray({ max: 200 }),
  body('permissionCodes.*').optional().isString().trim().isLength({ min: 1, max: 100 }),
];

export const replaceRolePermissionsValidator = [
  ...roleIdParamValidator,
  body('permissionCodes').isArray({ max: 200 }),
  body('permissionCodes.*').isString().trim().isLength({ min: 1, max: 100 }),
];
