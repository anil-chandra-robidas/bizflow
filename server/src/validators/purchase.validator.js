import { body,param,query,header } from 'express-validator';

export const purchaseIdParamValidator=[param('id').isInt({min:1}).toInt()];
export const listPurchasesValidator=[
 query('search').optional().isString().trim().isLength({max:100}),
 query('supplierId').optional().isInt({min:1}).toInt(),
 query('purchaseStatus').optional().isIn(['all','draft','ordered','partial_received','received','cancelled']),
 query('paymentStatus').optional().isIn(['all','pending','partial','paid']),
 query('startDate').optional().isISO8601().toDate(),
 query('endDate').optional().isISO8601().toDate(),
 query('sortBy').optional().isIn(['poNumber','orderDate','grandTotal','paymentStatus','purchaseStatus','createdAt']),
 query('sortOrder').optional().isIn(['asc','desc']),
 query('page').optional().isInt({min:1}).toInt(),
 query('limit').optional().isInt({min:1,max:100}).toInt(),
];
export const createPurchaseValidator=[
 body('supplierId').isInt({min:1}).toInt(),
 body('orderDate').optional().isISO8601(),
 body('expectedDate').optional({values:'null'}).isISO8601(),
 body('warehouseLocation').optional({values:'null'}).isString().trim().isLength({min:1,max:150}),
 body('discountAmount').optional({values:'null'}).isFloat({min:0}).toFloat(),
 body('notes').optional({values:'null'}).isString().trim().isLength({max:2000}),
 body('items').isArray({min:1,max:100}),
 body('items.*.productId').isInt({min:1}).toInt(),
 body('items.*.quantity').isInt({min:1,max:100000}).toInt(),
];
export const updatePurchaseStatusValidator=[
 ...purchaseIdParamValidator,
 body('purchaseStatus').isIn(['draft','ordered','cancelled']).withMessage('Invalid purchase status.'),
];
export const receivePurchaseValidator=[
 ...purchaseIdParamValidator,
 header('Idempotency-Key').exists({checkNull:true}).bail().matches(/^[A-Za-z0-9._~-]{1,128}$/).withMessage('A valid Idempotency-Key header is required.'),
 body('items').optional().isArray({max:100}),
 body('items.*.purchaseItemId').optional().isInt({min:1}).toInt(),
 body('items.*.receivedQuantity').optional().isInt({min:0,max:100000}).toInt(),
 body('receiveAll').optional().isBoolean().toBoolean(),
];
export const recordPurchasePaymentValidator=[
 ...purchaseIdParamValidator,
 header('Idempotency-Key').exists({checkNull:true}).bail().matches(/^[A-Za-z0-9._~-]{1,128}$/).withMessage('A valid Idempotency-Key header is required.'),
 body('amount').isFloat({min:0.01}).toFloat(),
 body('paymentMethod').isIn(['cash','card','bank_transfer','check','online']),
 body('referenceNumber').optional({values:'null'}).isString().trim().isLength({max:120}),
 body('notes').optional({values:'null'}).isString().trim().isLength({max:2000}),
];
