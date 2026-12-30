import crypto from 'node:crypto';
import { withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import {
  findInventoryItems,
  findInventoryReconciliation,
  findInventorySummary,
  findInventoryTransactions,
  insertInventoryTransaction,
} from '../repositories/inventory.repository.js';
import {
  findProductById,
  updateProductStockBalance,
} from '../repositories/product.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/pagination.js';
import { computeStockStatus } from './product.service.js';

function roundMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

function mapInventoryItemDto(row) {
  const stockQuantity = Number(row.stock_quantity || 0);
  const minStockLevel = Number(row.min_stock_level || 0);
  return {
    id: Number(row.id),
    categoryId: row.category_id !== null ? Number(row.category_id) : null,
    categoryName: row.category_name || 'Uncategorized',
    categoryCode: row.category_code || null,
    sku: row.sku,
    name: row.name,
    unit: row.unit || 'pcs',
    purchasePrice: roundMoney(row.purchase_price),
    sellingPrice: roundMoney(row.selling_price),
    stockQuantity,
    minStockLevel,
    deficit: Math.max(0, minStockLevel - stockQuantity),
    stockValue: roundMoney(row.stock_value),
    stockStatus: computeStockStatus(stockQuantity, minStockLevel),
    status: row.status,
    updatedAt: row.updated_at,
  };
}

function mapTransactionDto(row) {
  return {
    id: Number(row.id),
    productId: Number(row.product_id),
    productName: row.product_name,
    productSku: row.product_sku,
    productUnit: row.product_unit || 'pcs',
    currentStock: Number(row.current_stock || 0),
    createdBy: Number(row.created_by),
    actorName: row.actor_name || 'System',
    transactionType: row.transaction_type,
    quantityChange: Number(row.quantity_change),
    quantityBefore: Number(row.quantity_before),
    quantityAfter: Number(row.quantity_after),
    referenceType: row.reference_type,
    referenceId: row.reference_id !== null ? Number(row.reference_id) : null,
    referenceCode: row.reference_code,
    warehouseLocation: row.warehouse_location,
    notes: row.notes || '',
    createdAt: row.created_at,
  };
}

export async function getInventoryOverview(companyId, queryParams = {}) {
  const { page, limit, offset } = parsePaginationParams(queryParams, {
    defaultLimit: 20,
    maxLimit: 100,
  });

  const lowStock = queryParams.lowStock === 'true' || queryParams.lowStock === '1';

  const [summaryRow, itemsResult] = await Promise.all([
    findInventorySummary(companyId),
    findInventoryItems(companyId, {
      search: queryParams.search || '',
      categoryId: queryParams.categoryId ? Number(queryParams.categoryId) : null,
      lowStock,
      stockStatus: queryParams.stockStatus || 'all',
      sortBy: queryParams.sortBy || 'stockQuantity',
      sortOrder: queryParams.sortOrder || 'asc',
      limit,
      offset,
    }),
  ]);

  return {
    summary: {
      totalStockValue: roundMoney(summaryRow.total_stock_value),
      totalRetailValue: roundMoney(summaryRow.total_retail_value),
      totalUnits: Number(summaryRow.total_units || 0),
      totalSkus: Number(summaryRow.total_skus || 0),
      activeSkus: Number(summaryRow.active_skus || 0),
      lowStockCount: Number(summaryRow.low_stock_count || 0),
      lowStockOnlyCount: Number(summaryRow.low_stock_only_count || 0),
      outOfStockCount: Number(summaryRow.out_of_stock_count || 0),
    },
    items: itemsResult.rows.map(mapInventoryItemDto),
    pagination: buildPaginationMeta(itemsResult.total, page, limit),
  };
}

export async function listInventoryTransactions(companyId, queryParams = {}) {
  const startDate = queryParams.startDate || null;
  const endDate = queryParams.endDate || null;

  if (startDate && endDate && startDate > endDate) {
    throw new AppError('startDate must be before or equal to endDate.', 400);
  }

  const { page, limit, offset } = parsePaginationParams(queryParams, {
    defaultLimit: 15,
    maxLimit: 100,
  });

  const { rows, total } = await findInventoryTransactions(companyId, {
    productId: queryParams.productId ? Number(queryParams.productId) : null,
    search: queryParams.search || '',
    transactionType: queryParams.transactionType || 'all',
    startDate,
    endDate,
    limit,
    offset,
  });

  return {
    transactions: rows.map(mapTransactionDto),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function createStockAdjustment(companyId, userId, payload, auditMeta = {}) {
  const productId = Number(payload.productId);
  const adjustmentType = payload.adjustmentType;
  const warehouseLocation = payload.warehouseLocation
    ? String(payload.warehouseLocation).trim()
    : 'Main Warehouse';
  const notes = payload.notes ? String(payload.notes).trim() : null;

  return withTransaction(async (client) => {
    // Acquire row-level FOR UPDATE lock to serialize concurrent stock updates
    const product = await findProductById(companyId, productId, client, { forUpdate: true });
    if (!product) {
      throw new AppError('Product not found.', 404);
    }

    const quantityBefore = Number(product.stock_quantity);
    let transactionType = adjustmentType;
    let quantityChange = 0;

    if (adjustmentType === 'cycle_count') {
      const countedQuantity = Number(payload.countedQuantity);
      quantityChange = countedQuantity - quantityBefore;
      if (quantityChange === 0) {
        throw new AppError(
          `Counted stock (${countedQuantity}) matches current stock (${quantityBefore}); no adjustment required.`,
          400,
        );
      }
      transactionType = quantityChange > 0 ? 'adjustment_in' : 'adjustment_out';
    } else if (adjustmentType === 'adjustment_in') {
      quantityChange = Number(payload.quantity);
    } else if (adjustmentType === 'adjustment_out' || adjustmentType === 'damage_out') {
      quantityChange = -Number(payload.quantity);
    }

    const quantityAfter = quantityBefore + quantityChange;
    if (quantityAfter < 0) {
      throw new AppError(
        `Insufficient stock for ${product.name} (${product.sku}). Available: ${quantityBefore}, requested deduction: ${Math.abs(quantityChange)}.`,
        409,
      );
    }

    const updatedProduct = await updateProductStockBalance(
      client,
      companyId,
      productId,
      quantityAfter,
    );

    const year = new Date().getUTCFullYear();
    const referenceCode = payload.referenceCode
      ? String(payload.referenceCode).trim().toUpperCase()
      : `ADJ-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const txnRow = await insertInventoryTransaction(client, {
      companyId,
      productId,
      createdBy: userId,
      transactionType,
      quantityChange,
      quantityBefore,
      quantityAfter,
      referenceType: 'manual_adjustment',
      referenceId: null,
      referenceCode,
      warehouseLocation,
      notes:
        notes ||
        (adjustmentType === 'cycle_count'
          ? `Cycle count audit adjusted stock from ${quantityBefore} to ${quantityAfter}`
          : null),
    });

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'inventory.adjusted',
      entityType: 'product',
      entityId: productId,
      description: `Adjusted ${product.name} (${product.sku}) stock by ${quantityChange > 0 ? `+${quantityChange}` : quantityChange} (${quantityBefore} -> ${quantityAfter})`,
      oldValues: { stockQuantity: quantityBefore },
      newValues: {
        sku: product.sku,
        transactionType,
        quantityChange,
        stockQuantity: quantityAfter,
        referenceCode,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return {
      product: {
        id: Number(updatedProduct.id),
        sku: updatedProduct.sku,
        name: updatedProduct.name,
        unit: updatedProduct.unit,
        stockQuantity: Number(updatedProduct.stock_quantity),
        minStockLevel: Number(updatedProduct.min_stock_level),
        stockStatus: computeStockStatus(
          updatedProduct.stock_quantity,
          updatedProduct.min_stock_level,
        ),
      },
      transaction: {
        id: Number(txnRow.id),
        productId: Number(txnRow.product_id),
        transactionType: txnRow.transaction_type,
        quantityChange: Number(txnRow.quantity_change),
        quantityBefore: Number(txnRow.quantity_before),
        quantityAfter: Number(txnRow.quantity_after),
        referenceType: txnRow.reference_type,
        referenceCode: txnRow.reference_code,
        warehouseLocation: txnRow.warehouse_location,
        notes: txnRow.notes || '',
        createdAt: txnRow.created_at,
      },
    };
  });
}

export async function getInventoryReconciliation(companyId) {
  const rows = await findInventoryReconciliation(companyId);
  const items = rows.map((row) => ({
    productId: Number(row.product_id),
    sku: row.sku,
    name: row.name,
    stockQuantity: Number(row.stock_quantity),
    ledgerBalance: Number(row.ledger_balance),
    discrepancy: Number(row.discrepancy),
    balanced: Number(row.discrepancy) === 0,
  }));

  const discrepancies = items.filter((item) => !item.balanced);
  return {
    isBalanced: discrepancies.length === 0,
    totalProductsChecked: items.length,
    discrepancyCount: discrepancies.length,
    discrepancies,
    items,
  };
}
