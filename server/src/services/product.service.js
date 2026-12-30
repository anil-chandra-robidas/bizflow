import { withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import { findCategoryById } from '../repositories/category.repository.js';
import {
  findInventoryTransactions,
  insertInventoryTransaction,
} from '../repositories/inventory.repository.js';
import {
  findProductById,
  findProductBySku,
  findProductsByCompany,
  insertProduct,
  softDeleteProductById,
  updateProductById,
} from '../repositories/product.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/pagination.js';

function roundMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

export function computeStockStatus(stockQuantity, minStockLevel) {
  const qty = Number(stockQuantity || 0);
  const min = Number(minStockLevel || 0);
  if (qty <= 0) return 'out_of_stock';
  if (qty <= min) return 'low_stock';
  return 'in_stock';
}

export function computeGrossMarginPct(purchasePrice, sellingPrice) {
  const cost = Number(purchasePrice || 0);
  const sell = Number(sellingPrice || 0);
  if (sell <= 0) return 0;
  return Number((((sell - cost) / sell) * 100).toFixed(1));
}

export function mapProductDto(row) {
  const purchasePrice = roundMoney(row.purchase_price);
  const sellingPrice = roundMoney(row.selling_price);
  const stockQuantity = Number(row.stock_quantity || 0);
  const minStockLevel = Number(row.min_stock_level || 0);

  return {
    id: Number(row.id),
    companyId: Number(row.company_id),
    categoryId: row.category_id !== null ? Number(row.category_id) : null,
    categoryName: row.category_name || null,
    categoryCode: row.category_code || null,
    sku: row.sku,
    name: row.name,
    description: row.description || '',
    unit: row.unit || 'pcs',
    purchasePrice,
    sellingPrice,
    stockQuantity,
    minStockLevel,
    stockValue: roundMoney(stockQuantity * purchasePrice),
    grossMarginPct: computeGrossMarginPct(purchasePrice, sellingPrice),
    stockStatus: computeStockStatus(stockQuantity, minStockLevel),
    imageUrl: row.image_url || null,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function listProducts(companyId, queryParams = {}) {
  const { page, limit, offset } = parsePaginationParams(queryParams, {
    defaultLimit: 10,
    maxLimit: 100,
  });

  const { rows, total } = await findProductsByCompany(companyId, {
    search: queryParams.search || '',
    categoryId: queryParams.categoryId ? Number(queryParams.categoryId) : null,
    status: queryParams.status || 'all',
    stockStatus: queryParams.stockStatus || 'all',
    sortBy: queryParams.sortBy || 'name',
    sortOrder: queryParams.sortOrder || 'asc',
    limit,
    offset,
    paginate: true,
  });

  return {
    products: rows.map(mapProductDto),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function exportProductsCsv(companyId, queryParams = {}) {
  const { rows } = await findProductsByCompany(companyId, {
    search: queryParams.search || '',
    categoryId: queryParams.categoryId ? Number(queryParams.categoryId) : null,
    status: queryParams.status || 'all',
    stockStatus: queryParams.stockStatus || 'all',
    sortBy: queryParams.sortBy || 'name',
    sortOrder: queryParams.sortOrder || 'asc',
    paginate: false,
  });

  const headers = [
    'SKU',
    'Name',
    'Category',
    'Unit',
    'Purchase Price',
    'Selling Price',
    'Stock Quantity',
    'Min Stock Level',
    'Stock Status',
    'Catalog Status',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => {
      const dto = mapProductDto(row);
      return [
        dto.sku,
        dto.name,
        dto.categoryName || 'Uncategorized',
        dto.unit,
        dto.purchasePrice.toFixed(2),
        dto.sellingPrice.toFixed(2),
        dto.stockQuantity,
        dto.minStockLevel,
        dto.stockStatus,
        dto.status,
      ]
        .map(escapeCsvCell)
        .join(',');
    }),
  ];

  return lines.join('\r\n');
}

export async function getProductDetails(companyId, productId) {
  const productRow = await findProductById(companyId, productId);
  if (!productRow) {
    throw new AppError('Product not found.', 404);
  }

  const { rows: recentMovements } = await findInventoryTransactions(companyId, {
    productId,
    limit: 10,
    offset: 0,
  });

  return {
    product: mapProductDto(productRow),
    recentMovements: recentMovements.map((m) => ({
      id: Number(m.id),
      transactionType: m.transaction_type,
      quantityChange: Number(m.quantity_change),
      quantityBefore: Number(m.quantity_before),
      quantityAfter: Number(m.quantity_after),
      referenceType: m.reference_type,
      referenceId: m.reference_id !== null ? Number(m.reference_id) : null,
      referenceCode: m.reference_code,
      warehouseLocation: m.warehouse_location,
      notes: m.notes || '',
      actorName: m.actor_name || 'System',
      createdAt: m.created_at,
    })),
  };
}

export async function createProduct(companyId, userId, payload, auditMeta = {}) {
  const name = String(payload.name || '').trim();
  const sku = String(payload.sku || '').trim().toUpperCase();
  const categoryId =
    payload.categoryId !== undefined && payload.categoryId !== null && payload.categoryId !== ''
      ? Number(payload.categoryId)
      : null;
  const description = payload.description ? String(payload.description).trim() : null;
  const unit = payload.unit ? String(payload.unit).trim() : 'pcs';
  const purchasePrice = roundMoney(payload.purchasePrice);
  const sellingPrice = roundMoney(payload.sellingPrice);
  const stockQuantity = Number(payload.stockQuantity ?? 0);
  const minStockLevel = Number(payload.minStockLevel ?? 0);
  const imageUrl = payload.imageUrl ? String(payload.imageUrl).trim() : null;
  const status = payload.status || 'active';
  const warehouseLocation = payload.warehouseLocation
    ? String(payload.warehouseLocation).trim()
    : 'Main Warehouse';

  return withTransaction(async (client) => {
    let category = null;
    if (categoryId) {
      category = await findCategoryById(companyId, categoryId, client, { forShare: true });
      if (!category) {
        throw new AppError('Selected category does not exist in this company.', 400);
      }
    }

    const skuConflict = await findProductBySku(companyId, sku, {}, client);
    if (skuConflict) {
      throw new AppError(`A product with SKU "${sku}" already exists in this company.`, 409);
    }

    const created = await insertProduct(client, {
      companyId,
      categoryId,
      sku,
      name,
      description,
      unit,
      purchasePrice,
      sellingPrice,
      stockQuantity,
      minStockLevel,
      imageUrl,
      status,
    });

    // Enforce ledger invariant: initial positive stock must record an opening_stock movement
    if (stockQuantity > 0) {
      const year = new Date().getUTCFullYear();
      await insertInventoryTransaction(client, {
        companyId,
        productId: created.id,
        createdBy: userId,
        transactionType: 'opening_stock',
        quantityChange: stockQuantity,
        quantityBefore: 0,
        quantityAfter: stockQuantity,
        referenceType: 'opening_balance',
        referenceId: created.id,
        referenceCode: `OPEN-${year}-${created.id}`,
        warehouseLocation,
        notes: 'Initial opening stock recorded upon product creation',
      });
    }

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'product.created',
      entityType: 'product',
      entityId: created.id,
      description: `Created product ${created.name} (${created.sku}) with stock ${stockQuantity} ${created.unit}`,
      newValues: {
        sku: created.sku,
        name: created.name,
        purchasePrice,
        sellingPrice,
        stockQuantity,
        status: created.status,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return mapProductDto({
      ...created,
      category_name: category?.name || null,
      category_code: category?.code || null,
    });
  });
}

export async function updateProduct(companyId, userId, productId, payload, auditMeta = {}) {
  const name = String(payload.name || '').trim();
  const sku = String(payload.sku || '').trim().toUpperCase();
  const categoryId =
    payload.categoryId !== undefined && payload.categoryId !== null && payload.categoryId !== ''
      ? Number(payload.categoryId)
      : null;
  const description = payload.description ? String(payload.description).trim() : null;
  const unit = payload.unit ? String(payload.unit).trim() : 'pcs';
  const purchasePrice = roundMoney(payload.purchasePrice);
  const sellingPrice = roundMoney(payload.sellingPrice);
  const minStockLevel = Number(payload.minStockLevel ?? 0);
  const imageUrl = payload.imageUrl ? String(payload.imageUrl).trim() : null;

  return withTransaction(async (client) => {
    const existing = await findProductById(companyId, productId, client, { forUpdate: true });
    if (!existing) {
      throw new AppError('Product not found.', 404);
    }

    // Never allow direct stock edits without recording a ledger transaction
    const requestedStock =
      payload.stockQuantity !== undefined && payload.stockQuantity !== null
        ? Number(payload.stockQuantity)
        : payload.stock_quantity !== undefined && payload.stock_quantity !== null
          ? Number(payload.stock_quantity)
          : null;

    if (requestedStock !== null && requestedStock !== Number(existing.stock_quantity)) {
      throw new AppError(
        'Direct stock quantity edits are not permitted. Use Stock Adjustment to record inventory movements.',
        400,
      );
    }

    let category = null;
    if (categoryId) {
      category = await findCategoryById(companyId, categoryId, client, { forShare: true });
      if (!category) {
        throw new AppError('Selected category does not exist in this company.', 400);
      }
    }

    const skuConflict = await findProductBySku(
      companyId,
      sku,
      { excludeId: productId },
      client,
    );
    if (skuConflict) {
      throw new AppError(`A product with SKU "${sku}" already exists in this company.`, 409);
    }

    const updated = await updateProductById(client, companyId, productId, {
      categoryId,
      sku,
      name,
      description,
      unit,
      purchasePrice,
      sellingPrice,
      minStockLevel,
      imageUrl,
      status: payload.status || existing.status,
    });

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'product.updated',
      entityType: 'product',
      entityId: updated.id,
      description: `Updated product ${updated.name} (${updated.sku})`,
      oldValues: {
        sku: existing.sku,
        name: existing.name,
        purchasePrice: roundMoney(existing.purchase_price),
        sellingPrice: roundMoney(existing.selling_price),
        minStockLevel: Number(existing.min_stock_level),
        status: existing.status,
      },
      newValues: {
        sku: updated.sku,
        name: updated.name,
        purchasePrice,
        sellingPrice,
        minStockLevel,
        status: updated.status,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return mapProductDto({
      ...updated,
      category_name: category?.name || null,
      category_code: category?.code || null,
    });
  });
}

export async function deleteProduct(companyId, userId, productId, auditMeta = {}) {
  return withTransaction(async (client) => {
    const existing = await findProductById(companyId, productId, client, { forUpdate: true });
    if (!existing) {
      throw new AppError('Product not found.', 404);
    }

    const deleted = await softDeleteProductById(client, companyId, productId);

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'product.deleted',
      entityType: 'product',
      entityId: existing.id,
      description: `Archived product ${existing.name} (${existing.sku})`,
      oldValues: {
        sku: existing.sku,
        name: existing.name,
        stockQuantity: Number(existing.stock_quantity),
        status: existing.status,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return {
      id: Number(deleted.id),
      sku: deleted.sku,
      name: deleted.name,
      status: deleted.status,
      deletedAt: deleted.deleted_at,
    };
  });
}
