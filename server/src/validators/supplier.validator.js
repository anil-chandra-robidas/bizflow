import { body, param, query } from 'express-validator';

export const supplierIdParamValidator=[
 param('id').isInt({min:1}).toInt(),
];
export const listSuppliersValidator=[
 query('search').optional().isString().trim().isLength({max:100}),
 query('status').optional().isIn(['all','active','inactive']),
 query('sortBy').optional().isIn(['companyName','contactPerson','outstanding','createdAt']),
 query('sortOrder').optional().isIn(['asc','desc']),
 query('page').optional().isInt({min:1}).toInt(),
 query('limit').optional().isInt({min:1,max:100}).toInt(),
];
const supplierFields=[
 body('companyName').isString().trim().isLength({min:1,max:200}),
 body('contactPerson').optional({values:'null'}).isString().trim().isLength({max:150}),
 body('email').optional({values:'null'}).isEmail().normalizeEmail().isLength({max:255}),
 body('phone').optional({values:'null'}).isString().trim().isLength({max:50}),
 body('address').optional({values:'null'}).isString().trim(),
 body('taxNumber').optional({values:'null'}).isString().trim().isLength({max:100}),
 body('paymentTerms').optional().isIn(['due_on_receipt','net_15','net_30']),
 body('status').optional().isIn(['active','inactive']),
 body('notes').optional({values:'null'}).isString().trim().isLength({max:2000}),
];
export const createSupplierValidator=supplierFields;
export const updateSupplierValidator=[...supplierIdParamValidator,...supplierFields];
