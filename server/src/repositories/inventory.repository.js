import { query } from '../config/db.js';

const ITEM_SORT_COLUMNS = {
  name: 'LOWER(p.name)',
  sku: 'UPPER(p.sku)',
  stockQuantity: 'p.stock_quantity',
  minStockLevel: 'p.min_stock_level',
  stockValue: '(p.stock_quantity * p.purchase_price)',
  sellingPrice: 'p.selling_price',
};

function getRunner(client) {
  return client || { query };
}

export async function findInventorySummary(companyId) {
  const { rows } = await query(
    `SELECT COALESCE(SUM(stock_quantity * purchase_price), 0) AS total_stock_value,
            COALESCE(SUM(stock_quantity * selling_price), 0) AS total_retail_value,
            COALESCE(SUM(stock_quantity), 0)::int AS total_units,
            COUNT(*)::int AS total_skus,
            COUNT(*) FILTER (WHERE status = 'active')::int AS active_skus,
            COUNT(*) FILTER (
              WHERE status = 'active' AND stock_quantity <= min_stock_level
            )::int AS low_stock_count,
            COUNT(*) FILTER (
              WHERE status = 'active' AND stock_quantity > 0 AND stock_quantity <= min_stock_level
            )::int AS low_stock_only_count,
            COUNT(*) FILTER (
              WHERE status = 'active' AND stock_quantity = 0
            )::int AS out_of_stock_count
     FROM products
     WHERE company_id = $1
       AND deleted_at IS NULL`,
    [companyId],
  );
  return rows[0];
}

export async function findInventoryItems(
  companyId,
  {
    search = '',
    categoryId = null,
    lowStock = false,
    stockStatus = 'all',
    sortBy = 'stockQuantity',
    sortOrder = 'asc',
    limit = 20,
    offset = 0,
  } = {},
) {
  const conditions = ['p.company_id = $1', 'p.deleted_at IS NULL'];
  const params = [companyId];

  if (lowStock) {
    conditions.push("p.status = 'active'");
    conditions.push('p.stock_quantity <= p.min_stock_level');
  }

  if (stockStatus === 'out_of_stock') {
    conditions.push('p.stock_quantity = 0');
  } else if (stockStatus === 'low_stock') {
    conditions.push('p.stock_quantity > 0 AND p.stock_quantity <= p.min_stock_level');
  } else if (stockStatus === 'in_stock') {
    conditions.push('p.stock_quantity > p.min_stock_level');
  }

  if (categoryId) {
    params.push(categoryId);
    conditions.push(`p.category_id = $${params.length}`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    conditions.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`);
  }

  const whereClause = conditions.join(' AND ');
  const sortExpr = ITEM_SORT_COLUMNS[sortBy] || ITEM_SORT_COLUMNS.stockQuantity;
  const direction = sortOrder === 'desc' ? 'DESC' : 'ASC';

  const countRes = await query(
    `SELECT COUNT(*)::int AS total
     FROM products p
     WHERE ${whereClause}`,
    params,
  );
  const total = countRes.rows[0]?.total || 0;

  const dataParams = [...params, limit, offset];
  const { rows } = await query(
    `SELECT p.id,
            p.company_id,
            p.category_id,
            c.name AS category_name,
            c.code AS category_code,
            p.sku,
            p.name,
            p.unit,
            p.purchase_price,
            p.selling_price,
            p.stock_quantity,
            p.min_stock_level,
            p.status,
            (p.stock_quantity * p.purchase_price) AS stock_value,
            p.updated_at
     FROM products p
     LEFT JOIN categories c
       ON c.id = p.category_id
      AND c.company_id = p.company_id
      AND c.deleted_at IS NULL
     WHERE ${whereClause}
     ORDER BY ${sortExpr} ${direction}, p.id ASC
     LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
    dataParams,
  );

  return { rows, total };
}

export async function findInventoryTransactions(
  companyId,
  {
    productId = null,
    search = '',
    transactionType = 'all',
    startDate = null,
    endDate = null,
    limit = 20,
    offset = 0,
  } = {},
  client = null,
) {
  const runner = getRunner(client);
  const conditions = ['it.company_id = $1'];
  const params = [companyId];

  if (productId) {
    params.push(productId);
    conditions.push(`it.product_id = $${params.length}`);
  }

  if (transactionType === 'in') {
    conditions.push(
      `it.transaction_type IN ('opening_stock', 'purchase_in', 'sale_return', 'adjustment_in')`,
    );
  } else if (transactionType === 'out') {
    conditions.push(
      `it.transaction_type IN ('sale_out', 'adjustment_out', 'damage_out')`,
    );
  } else if (transactionType === 'adjustment') {
    conditions.push(
      `it.transaction_type IN ('adjustment_in', 'adjustment_out', 'damage_out')`,
    );
  } else if (transactionType && transactionType !== 'all') {
    params.push(transactionType);
    conditions.push(`it.transaction_type = $${params.length}`);
  }

  if (startDate) {
    params.push(startDate);
    conditions.push(`(it.created_at AT TIME ZONE 'UTC')::date >= $${params.length}::date`);
  }

  if (endDate) {
    params.push(endDate);
    conditions.push(`(it.created_at AT TIME ZONE 'UTC')::date <= $${params.length}::date`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const pIdx = params.length;
    conditions.push(
      `(p.name ILIKE $${pIdx} OR p.sku ILIKE $${pIdx} OR COALESCE(it.reference_code, '') ILIKE $${pIdx} OR COALESCE(it.notes, '') ILIKE $${pIdx})`,
    );
  }

  const whereClause = conditions.join(' AND ');

  const countRes = await runner.query(
    `SELECT COUNT(*)::int AS total
     FROM inventory_transactions it
     JOIN products p
       ON p.id = it.product_id
      AND p.company_id = it.company_id
     WHERE ${whereClause}`,
    params,
  );
  const total = countRes.rows[0]?.total || 0;

  const dataParams = [...params, limit, offset];
  const { rows } = await runner.query(
    `SELECT it.id,
            it.company_id,
            it.product_id,
            p.name AS product_name,
            p.sku AS product_sku,
            p.unit AS product_unit,
            p.stock_quantity AS current_stock,
            it.created_by,
            u.full_name AS actor_name,
            it.transaction_type,
            it.quantity_change,
            it.quantity_before,
            it.quantity_after,
            it.reference_type,
            it.reference_id,
            it.reference_code,
            it.warehouse_location,
            it.notes,
            it.created_at
     FROM inventory_transactions it
     JOIN products p
       ON p.id = it.product_id
      AND p.company_id = it.company_id
     LEFT JOIN users u
       ON u.id = it.created_by
     WHERE ${whereClause}
     ORDER BY it.created_at DESC, it.id DESC
     LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
    dataParams,
  );

  return { rows, total };
}

export async function insertInventoryTransaction(
  client,
  {
    companyId,
    productId,
    createdBy,
    transactionType,
    quantityChange,
    quantityBefore,
    quantityAfter,
    referenceType,
    referenceId = null,
    referenceCode = null,
    warehouseLocation = 'Main Warehouse',
    notes = null,
  },
) {
  const { rows } = await client.query(
    `INSERT INTO inventory_transactions (
       company_id,
       product_id,
       created_by,
       transaction_type,
       quantity_change,
       quantity_before,
       quantity_after,
       reference_type,
       reference_id,
       reference_code,
       warehouse_location,
       notes
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id,
               company_id,
               product_id,
               created_by,
               transaction_type,
               quantity_change,
               quantity_before,
               quantity_after,
               reference_type,
               reference_id,
               reference_code,
               warehouse_location,
               notes,
               created_at`,
    [
      companyId,
      productId,
      createdBy,
      transactionType,
      quantityChange,
      quantityBefore,
      quantityAfter,
      referenceType,
      referenceId,
      referenceCode,
      warehouseLocation || 'Main Warehouse',
      notes || null,
    ],
  );
  return rows[0];
}

export async function findInventoryReconciliation(companyId) {
  const { rows } = await query(
    `SELECT p.id AS product_id,
            p.sku,
            p.name,
            p.stock_quantity,
            COALESCE(SUM(it.quantity_change), 0)::int AS ledger_balance,
            (p.stock_quantity - COALESCE(SUM(it.quantity_change), 0))::int AS discrepancy
     FROM products p
     LEFT JOIN inventory_transactions it
       ON it.product_id = p.id
      AND it.company_id = p.company_id
     WHERE p.company_id = $1
       AND p.deleted_at IS NULL
     GROUP BY p.id, p.sku, p.name, p.stock_quantity
     ORDER BY p.id ASC`,
    [companyId],
  );
  return rows;
}
