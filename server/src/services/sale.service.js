import crypto from 'node:crypto';
import { query, withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import {
  findFinancialWriteEvent,
  insertFinancialWriteEvent,
} from '../repositories/financial.repository.js';
import { findCustomerById } from '../repositories/customer.repository.js';
import { insertInventoryTransaction } from '../repositories/inventory.repository.js';
import {
  findProductById,
  updateProductStockBalance,
} from '../repositories/product.repository.js';
import {
  findSaleById,
  findSaleItems,
  findSalePayments,
  findSalesByCompany,
  findSalesOverview,
  insertSale,
  insertSaleIncome,
  insertSaleItem,
  insertPayment,
  updateSaleOrderStatus,
  updateSaleStockAndStatus,
} from '../repositories/sale.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/pagination.js';

function roundMoney(value) {
  return Number((Math.round((Number(value) + Number.EPSILON) * 100) / 100).toFixed(2));
}

const configuredCutoff = process.env.SALE_KEY_COMPATIBILITY_CUTOFF_UTC;
const SALE_KEY_COMPATIBILITY_CUTOFF = configuredCutoff
  ? new Date(configuredCutoff)
  : null;

function validateIdempotencyKey(key, { allowMissing = false } = {}) {
  if (!key) {
    if (
      allowMissing
      && (
        !SALE_KEY_COMPATIBILITY_CUTOFF
        || !Number.isNaN(SALE_KEY_COMPATIBILITY_CUTOFF.getTime())
          && Date.now() < SALE_KEY_COMPATIBILITY_CUTOFF.getTime()
      )
    ) return null;
    throw new AppError('A valid Idempotency-Key header is required.', 400);
  }
  if (!/^[A-Za-z0-9._~-]{1,128}$/.test(key)) {
    throw new AppError('A valid Idempotency-Key header is required.', 400);
  }
  return key;
}

function canonicalSaleCreateHash(payload) {
  const canonical = JSON.stringify({
    operationType: 'sale_create',
    version: 1,
    customerId: Number(payload.customerId),
    saleDate: payload.saleDate || null,
    dueDate: payload.dueDate || null,
    paymentTerms: payload.paymentTerms || 'due_on_receipt',
    discountAmount: roundMoney(payload.discountAmount || 0).toFixed(2),
    taxRate: roundMoney(payload.taxRate || 0).toFixed(2),
    paidAmount: roundMoney(payload.paidAmount || 0).toFixed(2),
    paymentMethod: payload.paymentMethod || 'bank_transfer',
    paymentReference: payload.paymentReference?.trim() || null,
    notes: payload.notes?.trim() || null,
    orderStatus: payload.orderStatus || 'completed',
    items: [...payload.items]
      .map((item) => ({
        productId: Number(item.productId),
        quantity: Number(item.quantity),
        discountAmount: roundMoney(item.discountAmount || 0).toFixed(2),
      }))
      .sort((a, b) => a.productId - b.productId),
  });
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function canonicalSalePaymentHash(saleId, payload) {
  const canonical = JSON.stringify({
    operationType: 'sale_payment',
    version: 1,
    saleId: Number(saleId),
    amount: roundMoney(payload.amount).toFixed(2),
    paymentMethod: payload.paymentMethod,
    referenceNumber: payload.referenceNumber?.trim() || null,
    notes: payload.notes?.trim() || null,
  });
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function replayOrConflict(event, operationType, requestHash) {
  if (!event) return null;
  if (event.operation_type !== operationType || event.request_hash !== requestHash) {
    throw new AppError('Idempotency-Key was already used with a different operation or payload.', 409);
  }
  return { status: Number(event.response_status), body: event.response_body };
}

function mapSale(row) {
  return {
    id: Number(row.id),
    companyId: Number(row.company_id),
    customerId: Number(row.customer_id),
    customerName: row.customer_name || null,
    customerEmail: row.customer_email || null,
    customerPhone: row.customer_phone || null,
    customerBillingAddress: row.customer_billing_address || null,
    invoiceNumber: row.invoice_number,
    saleDate: row.sale_date,
    dueDate: row.due_date,
    paymentTerms: row.payment_terms,
    subtotal: roundMoney(row.subtotal),
    discountAmount: roundMoney(row.discount_amount),
    taxRate: roundMoney(row.tax_rate),
    taxAmount: roundMoney(row.tax_amount),
    grandTotal: roundMoney(row.grand_total),
    paidAmount: roundMoney(row.paid_amount),
    outstandingBalance: roundMoney(Math.max(0, Number(row.grand_total) - Number(row.paid_amount))),
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    notes: row.notes || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function derivePaymentStatus(grandTotal, paidAmount) {
  if (grandTotal === 0) return 'paid';
  if (paidAmount <= 0) return 'pending';
  if (paidAmount >= grandTotal) return 'paid';
  return 'partial';
}

async function generateSequenceNumbers(client, companyId, prefix, table, column) {
  const year = new Date().getUTCFullYear();
  const maxResult = await client.query(
    `SELECT COALESCE(MAX(
       CASE WHEN ${column} ~ $2
            THEN NULLIF(SPLIT_PART(${column}, '-', 3), '')::int
       END
     ), 0)::int AS max_number
     FROM ${table}
     WHERE company_id = $1
       AND ${column} LIKE $3`,
    [companyId, `^${prefix}-[0-9]{4}-[0-9]+$`, `${prefix}-${year}-%`],
  );
  const sequence = Number(maxResult.rows[0].max_number || 0) + 1;
  return [`${prefix}-${year}-${String(sequence).padStart(4, '0')}`, `${prefix}-${year}-${String(sequence).padStart(4, '0')}`];
}

async function generateInvoiceNumber(client, companyId) {
  const year = new Date().getUTCFullYear();
  await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId]);
  const result = await client.query(
    `SELECT COALESCE(MAX(
       CASE WHEN invoice_number ~ '^INV-[0-9]{4}-[0-9]+$'
            THEN NULLIF(SPLIT_PART(invoice_number, '-', 3), '')::int
       END
     ), 0)::int AS max_number
     FROM sales
     WHERE company_id = $1
       AND invoice_number LIKE $2`,
    [companyId, `INV-${year}-%`],
  );
  const sequence = Number(result.rows[0].max_number || 0) + 1;
  return `INV-${year}-${String(sequence).padStart(4, '0')}`;
}

async function generatePaymentNumber(client, companyId) {
  const year = new Date().getUTCFullYear();
  const result = await client.query(
    `SELECT COALESCE(MAX(
       CASE WHEN payment_number ~ '^PAY-[0-9]{4}-[0-9]+$'
            THEN NULLIF(SPLIT_PART(payment_number, '-', 3), '')::int
       END
     ), 0)::int AS max_number
     FROM payments
     WHERE company_id = $1
       AND payment_number LIKE $2`,
    [companyId, `PAY-${year}-%`],
  );
  const sequence = Number(result.rows[0].max_number || 0) + 1;
  return `PAY-${year}-${String(sequence).padStart(4, '0')}`;
}

async function generateIncomeNumber(client, companyId) {
  const year = new Date().getUTCFullYear();
  const result = await client.query(
    `SELECT COALESCE(MAX(
       CASE WHEN income_number ~ '^INC-[0-9]{4}-[0-9]+$'
            THEN NULLIF(SPLIT_PART(income_number, '-', 3), '')::int
       END
     ), 0)::int AS max_number
     FROM income
     WHERE company_id = $1
       AND income_number LIKE $2`,
    [companyId, `INC-${year}-%`],
  );
  const sequence = Number(result.rows[0].max_number || 0) + 1;
  return `INC-${year}-${String(sequence).padStart(4, '0')}`;
}

export async function listSales(companyId, queryParams = {}) {
  const { page, limit, offset } = parsePaginationParams(queryParams, {
    defaultLimit: 20,
    maxLimit: 100,
  });
  const { rows, total } = await findSalesByCompany(companyId, {
    search: queryParams.search || '',
    customerId: queryParams.customerId ? Number(queryParams.customerId) : null,
    paymentStatus: queryParams.paymentStatus || 'all',
    orderStatus: queryParams.orderStatus || 'all',
    startDate: queryParams.startDate || null,
    endDate: queryParams.endDate || null,
    sortBy: queryParams.sortBy || 'saleDate',
    sortOrder: queryParams.sortOrder || 'desc',
    limit,
    offset,
  });
  return {
    sales: rows.map(mapSale),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getSalesOverview(companyId) {
  const [summary, list] = await Promise.all([
    findSalesOverview(companyId),
    findSalesByCompany(companyId, { limit: 10, offset: 0, sortBy: 'createdAt', sortOrder: 'desc' }),
  ]);
  return {
    summary: {
      grossSalesMtd: roundMoney(summary.gross_sales_mtd),
      completedOrdersMtd: Number(summary.completed_orders_mtd || 0),
      averageOrderValue: roundMoney(summary.average_order_value),
      pendingReceivables: roundMoney(summary.pending_receivables),
      pendingInvoiceCount: Number(summary.pending_invoice_count || 0),
    },
    recentSales: list.rows.map(mapSale),
  };
}

export async function getSaleDetails(companyId, saleId) {
  const sale = await findSaleById(companyId, saleId);
  if (!sale) throw new AppError('Sale not found.', 404);
  const [items, payments] = await Promise.all([
    findSaleItems(companyId, saleId),
    findSalePayments(companyId, saleId),
  ]);
  return {
    ...mapSale(sale),
    items: items.map((item) => ({
      id: Number(item.id),
      productId: Number(item.product_id),
      productName: item.product_name,
      sku: item.sku,
      quantity: Number(item.quantity),
      unitPrice: roundMoney(item.unit_price),
      discountAmount: roundMoney(item.discount_amount),
      lineTotal: roundMoney(item.line_total),
    })),
    payments: payments.map((payment) => ({
      id: Number(payment.id),
      paymentNumber: payment.payment_number,
      paymentType: payment.payment_type,
      amount: roundMoney(payment.amount),
      paymentMethod: payment.payment_method,
      paymentDate: payment.payment_date,
      referenceNumber: payment.reference_number,
      status: payment.status,
      notes: payment.notes,
      createdAt: payment.created_at,
    })),
  };
}

export async function createSale(companyId, userId, payload, auditMeta = {}) {
  const idempotencyKey = validateIdempotencyKey(auditMeta.idempotencyKey, { allowMissing: true });
  const requestHash = idempotencyKey ? canonicalSaleCreateHash(payload) : null;
  const customerId = Number(payload.customerId);
  const saleDate = payload.saleDate || new Date().toISOString().slice(0, 10);
  const dueDate = payload.dueDate || null;
  if (dueDate && dueDate < saleDate) throw new AppError('Due date cannot be before the sale date.', 400);

  const paymentTerms = payload.paymentTerms || 'due_on_receipt';
  const saleDiscount = roundMoney(payload.discountAmount || 0);
  const taxRate = roundMoney(payload.taxRate || 0);
  const paidAmount = roundMoney(payload.paidAmount || 0);
  if (saleDiscount < 0 || taxRate < 0 || taxRate > 100 || paidAmount < 0) {
    throw new AppError('Invalid discount, tax, or payment amount.', 400);
  }

  const seen = new Set();
  for (const item of payload.items) {
    const productId = Number(item.productId);
    if (seen.has(productId)) throw new AppError('Duplicate product in sale items.', 400);
    seen.add(productId);
  }

  try {
  return await withTransaction(async (client) => {
    await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId]);
    if (idempotencyKey) {
      const event = await findFinancialWriteEvent(client, companyId, userId, idempotencyKey);
      const replay = replayOrConflict(event, 'sale_create', requestHash);
      if (replay) return replay;
    }

    const customer = await findCustomerById(companyId, customerId, client);
    if (!customer) throw new AppError('Customer not found.', 404);

    const sortedItems = [...payload.items].sort(
      (a, b) => Number(a.productId) - Number(b.productId),
    );
    const calculatedItems = [];
    let subtotal = 0;

    for (const item of sortedItems) {
      const productId = Number(item.productId);
      const quantity = Number(item.quantity);
      const lineDiscount = roundMoney(item.discountAmount || 0);
      const product = await findProductById(companyId, productId, client, { forUpdate: true });
      if (!product) throw new AppError(`Product ${productId} not found.`, 404);
      if (product.status !== 'active') throw new AppError(`Product ${product.name} is inactive.`, 409);
      if (!Number.isInteger(quantity) || quantity < 1) {
        throw new AppError(`Invalid quantity for ${product.name}.`, 400);
      }
      const stockQuantity = Number(product.stock_quantity);
      if (stockQuantity < quantity) {
        throw new AppError(
          `Insufficient stock for ${product.name} (${product.sku}). Available: ${stockQuantity}, requested: ${quantity}.`,
          409,
        );
      }

      const unitPrice = roundMoney(product.selling_price);
      const lineBeforeDiscount = roundMoney(unitPrice * quantity);
      if (lineDiscount < 0 || lineDiscount > lineBeforeDiscount) {
        throw new AppError(`Invalid line discount for ${product.name}.`, 400);
      }
      const lineTotal = roundMoney(lineBeforeDiscount - lineDiscount);
      subtotal = roundMoney(subtotal + lineTotal);
      calculatedItems.push({
        product,
        quantity,
        unitPrice,
        lineDiscount,
        lineTotal,
      });
    }

    if (saleDiscount > subtotal) throw new AppError('Sale discount cannot exceed subtotal.', 400);
    const taxableAmount = roundMoney(subtotal - saleDiscount);
    const taxAmount = roundMoney(taxableAmount * (taxRate / 100));
    const grandTotal = roundMoney(taxableAmount + taxAmount);
    if (paidAmount > grandTotal) throw new AppError('Paid amount cannot exceed grand total.', 400);
    const paymentStatus = derivePaymentStatus(grandTotal, paidAmount);
    const orderStatus = payload.orderStatus || 'completed';
    const invoiceNumber = await generateInvoiceNumber(client, companyId);

    const sale = await insertSale(client, {
      companyId,
      customerId,
      userId,
      invoiceNumber,
      saleDate,
      dueDate,
      paymentTerms,
      subtotal,
      discountAmount: saleDiscount,
      taxRate,
      taxAmount,
      grandTotal,
      paidAmount,
      paymentStatus,
      orderStatus,
      notes: payload.notes ? String(payload.notes).trim() : null,
    });

    for (const item of calculatedItems) {
      await insertSaleItem(client, {
        companyId,
        saleId: sale.id,
        productId: item.product.id,
        productName: item.product.name,
        sku: item.product.sku,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountAmount: item.lineDiscount,
        lineTotal: item.lineTotal,
      });

      const quantityBefore = Number(item.product.stock_quantity);
      const quantityAfter = quantityBefore - item.quantity;
      await updateProductStockBalance(client, companyId, item.product.id, quantityAfter);
      await insertInventoryTransaction(client, {
        companyId,
        productId: item.product.id,
        createdBy: userId,
        transactionType: 'sale_out',
        quantityChange: -item.quantity,
        quantityBefore,
        quantityAfter,
        referenceType: 'sale',
        referenceId: sale.id,
        referenceCode: invoiceNumber,
        warehouseLocation: 'Main Warehouse',
        notes: `Sale ${invoiceNumber}`,
      });
    }

    let initialPayment = null;
    if (paidAmount > 0) {
      const paymentNumber = await generatePaymentNumber(client, companyId);
      const incomeNumber = await generateIncomeNumber(client, companyId);
      initialPayment = await insertPayment(client, {
        companyId,
        saleId: sale.id,
        paymentNumber,
        amount: paidAmount,
        paymentMethod: payload.paymentMethod || 'bank_transfer',
        referenceNumber: payload.paymentReference || null,
        notes: payload.notes ? String(payload.notes).trim() : null,
        userId,
      });
      await insertSaleIncome(client, {
        companyId,
        incomeNumber,
        title: `Invoice Payment ${invoiceNumber}`,
        sourceName: customer.name,
        saleId: sale.id,
        paymentId: initialPayment.id,
        amount: paidAmount,
        paymentMethod: payload.paymentMethod || 'bank_transfer',
        referenceNumber: payload.paymentReference || null,
        userId,
      });
    }

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'sale.created',
      entityType: 'sale',
      entityId: sale.id,
      description: `Created sale ${invoiceNumber}`,
      newValues: {
        invoiceNumber,
        customerId,
        subtotal,
        discountAmount: saleDiscount,
        taxRate,
        taxAmount,
        grandTotal,
        paidAmount,
        paymentStatus,
        orderStatus,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    const data = getCreatedSaleDto(sale, calculatedItems, initialPayment);
    const body = { success: true, message: 'Sale created successfully.', data };
    if (idempotencyKey) {
      await insertFinancialWriteEvent(client, {
        companyId,
        actorUserId: userId,
        operationType: 'sale_create',
        idempotencyKey,
        requestHash,
        responseStatus: 201,
        responseBody: body,
        saleId: sale.id,
        paymentId: initialPayment?.id || null,
        incomeId: initialPayment
          ? (await client.query(
              'SELECT id FROM income WHERE company_id = $1 AND payment_id = $2 LIMIT 1',
              [companyId, initialPayment.id],
            )).rows[0]?.id || null
          : null,
      });
    }
    return { status: 201, body };
  });
  } catch (error) {
    if (error?.code === '23505' && idempotencyKey) {
      const event = await query(
        `SELECT operation_type, request_hash, response_status, response_body
         FROM financial_write_events
         WHERE company_id = $1 AND actor_user_id = $2 AND idempotency_key = $3
         LIMIT 1`,
        [companyId, userId, idempotencyKey],
      );
      const replay = replayOrConflict(event.rows[0], 'sale_create', requestHash);
      if (replay) return replay;
    }
    throw error;
  }
}

function getCreatedSaleDto(sale, items, payment) {
  return {
    sale: mapSale(sale),
    items: items.map((item) => ({
      productId: Number(item.product.id),
      productName: item.product.name,
      sku: item.product.sku,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountAmount: item.lineDiscount,
      lineTotal: item.lineTotal,
    })),
    payment: payment ? {
      id: Number(payment.id),
      paymentNumber: payment.payment_number,
      amount: roundMoney(payment.amount),
      paymentMethod: payment.payment_method,
    } : null,
  };
}

export async function recordSalePayment(companyId, userId, saleId, payload, auditMeta = {}) {
  const idempotencyKey = validateIdempotencyKey(auditMeta.idempotencyKey, { allowMissing: true });
  const requestHash = idempotencyKey ? canonicalSalePaymentHash(saleId, payload) : null;
  const amount = roundMoney(payload.amount);
  if (amount <= 0) throw new AppError('Payment amount must be greater than zero.', 400);

  try {
  return await withTransaction(async (client) => {
    await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId]);
    if (idempotencyKey) {
      const event = await findFinancialWriteEvent(client, companyId, userId, idempotencyKey);
      const replay = replayOrConflict(event, 'sale_payment', requestHash);
      if (replay) return replay;
    }

    const sale = await findSaleById(companyId, saleId, client, { forUpdate: true });
    if (!sale) throw new AppError('Sale not found.', 404);
    if (sale.order_status === 'cancelled') throw new AppError('Cannot pay a cancelled sale.', 409);
    const outstanding = roundMoney(Number(sale.grand_total) - Number(sale.paid_amount));
    if (amount > outstanding) throw new AppError('Payment amount exceeds the outstanding balance.', 409);

    const paidAmount = roundMoney(Number(sale.paid_amount) + amount);
    const paymentStatus = derivePaymentStatus(Number(sale.grand_total), paidAmount);
    const paymentNumber = await generatePaymentNumber(client, companyId);
    const incomeNumber = await generateIncomeNumber(client, companyId);
    const payment = await insertPayment(client, {
      companyId,
      saleId,
      paymentNumber,
      amount,
      paymentMethod: payload.paymentMethod,
      referenceNumber: payload.referenceNumber || null,
      notes: payload.notes ? String(payload.notes).trim() : null,
      userId,
    });

    await insertSaleIncome(client, {
      companyId,
      incomeNumber,
      title: `Invoice Payment ${sale.invoice_number}`,
      sourceName: sale.customer_name,
      saleId,
      paymentId: payment.id,
      amount,
      paymentMethod: payload.paymentMethod,
      referenceNumber: payload.referenceNumber || null,
      userId,
    });

    const updated = await updateSaleStockAndStatus(client, companyId, saleId, {
      paidAmount,
      paymentStatus,
    });

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'sale.payment_recorded',
      entityType: 'sale',
      entityId: saleId,
      description: `Recorded payment ${paymentNumber} of ${amount} for ${sale.invoice_number}`,
      oldValues: { paidAmount: roundMoney(sale.paid_amount), paymentStatus: sale.payment_status },
      newValues: { paidAmount, paymentStatus },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    const data = {
      sale: mapSale(updated),
      payment: {
        id: Number(payment.id),
        paymentNumber: payment.payment_number,
        amount: roundMoney(payment.amount),
        paymentMethod: payment.payment_method,
      },
    };
    const body = { success: true, message: 'Payment recorded successfully.', data };
    if (idempotencyKey) {
      const incomeId = (await client.query(
        'SELECT id FROM income WHERE company_id = $1 AND payment_id = $2 LIMIT 1',
        [companyId, payment.id],
      )).rows[0]?.id;
      await insertFinancialWriteEvent(client, {
        companyId,
        actorUserId: userId,
        operationType: 'sale_payment',
        idempotencyKey,
        requestHash,
        responseStatus: 201,
        responseBody: body,
        saleId,
        paymentId: payment.id,
        incomeId,
      });
    }
    return { status: 201, body };
  });
  } catch (error) {
    if (error?.code === '23505' && idempotencyKey) {
      const event = await query(
        `SELECT operation_type, request_hash, response_status, response_body
         FROM financial_write_events
         WHERE company_id = $1 AND actor_user_id = $2 AND idempotency_key = $3
         LIMIT 1`,
        [companyId, userId, idempotencyKey],
      );
      const replay = replayOrConflict(event.rows[0], 'sale_payment', requestHash);
      if (replay) return replay;
    }
    throw error;
  }
}

export async function updateSaleStatus(companyId, userId, saleId, orderStatus, auditMeta = {}) {
  return withTransaction(async (client) => {
    const sale = await findSaleById(companyId, saleId, client, { forUpdate: true });
    if (!sale) throw new AppError('Sale not found.', 404);
    if (sale.order_status === 'cancelled') {
      throw new AppError('Cancelled sales cannot be changed back to active statuses.', 409);
    }
    if (orderStatus !== 'cancelled') {
      const updated = await updateSaleOrderStatus(client, companyId, saleId, orderStatus);
      await insertActivityLog(client, {
        companyId, userId, action: 'sale.status_updated', entityType: 'sale', entityId: saleId,
        description: `Updated sale ${sale.invoice_number} status to ${orderStatus}`,
        oldValues: { orderStatus: sale.order_status },
        newValues: { orderStatus },
        ipAddress: auditMeta.ipAddress,
        userAgent: auditMeta.userAgent,
      });
      return mapSale(updated);
    }

    const items = await findSaleItems(companyId, saleId, client);
    for (const item of [...items].sort((a, b) => Number(a.product_id) - Number(b.product_id))) {
      const product = await findProductById(companyId, Number(item.product_id), client, { forUpdate: true });
      if (!product) throw new AppError(`Product ${item.product_id} not found.`, 404);
      const quantityBefore = Number(product.stock_quantity);
      const quantityAfter = quantityBefore + Number(item.quantity);
      await updateProductStockBalance(client, companyId, Number(item.product_id), quantityAfter);
      await insertInventoryTransaction(client, {
        companyId,
        productId: Number(item.product_id),
        createdBy: userId,
        transactionType: 'sale_return',
        quantityChange: Number(item.quantity),
        quantityBefore,
        quantityAfter,
        referenceType: 'sale',
        referenceId: saleId,
        referenceCode: sale.invoice_number,
        warehouseLocation: 'Main Warehouse',
        notes: `Cancelled sale ${sale.invoice_number}`,
      });
    }

    const updated = await updateSaleOrderStatus(client, companyId, saleId, 'cancelled');
    await insertActivityLog(client, {
      companyId, userId, action: 'sale.cancelled', entityType: 'sale', entityId: saleId,
      description: `Cancelled sale ${sale.invoice_number} and restored stock`,
      oldValues: { orderStatus: sale.order_status },
      newValues: { orderStatus: 'cancelled' },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return mapSale(updated);
  });
}
