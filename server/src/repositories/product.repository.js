import { query } from '../config/db.js';

const SORT_COLUMNS = {
  name: 'LOWER(p.name)',
  sku: 'UPPER(p.sku)',
  category: "COALESCE(LOWER(c.name), 'zzz')",
  purchasePrice: 'p.purchase_price',
  sellingPrice: 'p.selling_price',
  stockQuantity: 'p.stock_quantity',
  createdAt: 'p.created_at',
};

function getRunner(client) {
  return client || { query };
}

function buildProductFilterClause(
  companyId,
  { search = '', categoryId = null, status = 'all', stockStatus = 'all' } = {},
) {
  const conditions = ['p.company_id = $1', 'p.deleted_at IS NULL'];
  const params = [companyId];

  if (categoryId) {
    params.push(categoryId);
    conditions.push(`p.category_id = $${params.length}`);
  }

  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`p.status = $${params.length}`);
  }

  if (stockStatus === 'out_of_stock') {
    conditions.push('p.stock_quantity = 0');
  } else if (stockStatus === 'low_stock') {
    conditions.push('p.stock_quantity > 0 AND p.stock_quantity <= p.min_stock_level');
  } else if (stockStatus === 'in_stock') {
    conditions.push('p.stock_quantity > p.min_stock_level');
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    conditions.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`);
  }

  return { whereClause: conditions.join(' AND '), params };
}

export async function findProductsByCompany(
  companyId,
  {
    search = '',
    categoryId = null,
    status = 'all',
    stockStatus = 'all',
    sortBy = 'name',
    sortOrder = 'asc',
    limit = 10,
    offset = 0,
    paginate = true,
  } = {},
) {
  const { whereClause, params } = buildProductFilterClause(companyId, {
    search,
    categoryId,
    status,
    stockStatus,
  });

  const sortExpr = SORT_COLUMNS[sortBy] || SORT_COLUMNS.name;
  const direction = sortOrder === 'desc' ? 'DESC' : 'ASC';

  const countRes = await query(
    `SELECT COUNT(*)::int AS total
     FROM products p
     WHERE ${whereClause}`,
    params,
  );
  const total = countRes.rows[0]?.total || 0;

  const limitSql = paginate
    ? `LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
    : '';
  const dataParams = paginate ? [...params, limit, offset] : params;

  const { rows } = await query(
    `SELECT p.id,
            p.company_id,
            p.category_id,
            c.name AS category_name,
            c.code AS category_code,
            p.sku,
            p.name,
            p.description,
            p.unit,
            p.purchase_price,
            p.selling_price,
            p.stock_quantity,
            p.min_stock_level,
            p.image_url,
            p.status,
            p.created_at,
            p.updated_at
     FROM products p
     LEFT JOIN categories c
       ON c.id = p.category_id
      AND c.company_id = p.company_id
      AND c.deleted_at IS NULL
     WHERE ${whereClause}
     ORDER BY ${sortExpr} ${direction}, p.id ASC
     ${limitSql}`,
    dataParams,
  );

  return { rows, total };
}

export async function findProductById(
  companyId,
  productId,
  client = null,
  { forUpdate = false } = {},
) {
  const runner = getRunner(client);

  if (forUpdate) {
    const { rows } = await runner.query(
      `SELECT id,
              company_id,
              category_id,
              sku,
              name,
              description,
              unit,
              purchase_price,
              selling_price,
              stock_quantity,
              min_stock_level,
              image_url,
              status,
              created_at,
              updated_at
       FROM products
       WHERE id = $1
         AND company_id = $2
         AND deleted_at IS NULL
       FOR UPDATE`,
      [productId, companyId],
    );
    return rows[0] || null;
  }

  const { rows } = await runner.query(
    `SELECT p.id,
            p.company_id,
            p.category_id,
            c.name AS category_name,
            c.code AS category_code,
            p.sku,
            p.name,
            p.description,
            p.unit,
            p.purchase_price,
            p.selling_price,
            p.stock_quantity,
            p.min_stock_level,
            p.image_url,
            p.status,
            p.created_at,
            p.updated_at
     FROM products p
     LEFT JOIN categories c
       ON c.id = p.category_id
      AND c.company_id = p.company_id
      AND c.deleted_at IS NULL
     WHERE p.id = $1
       AND p.company_id = $2
       AND p.deleted_at IS NULL
     LIMIT 1`,
    [productId, companyId],
  );
  return rows[0] || null;
}

export async function findProductBySku(
  companyId,
  sku,
  { excludeId = null } = {},
  client = null,
) {
  const runner = getRunner(client);
  const params = [companyId, sku];
  let excludeSql = '';
  if (excludeId) {
    params.push(excludeId);
    excludeSql = `AND id <> $${params.length}`;
  }

  const { rows } = await runner.query(
    `SELECT id, sku, name
     FROM products
     WHERE company_id = $1
       AND deleted_at IS NULL
       AND UPPER(sku) = UPPER($2)
       ${excludeSql}
     LIMIT 1`,
    params,
  );
  return rows[0] || null;
}

export async function insertProduct(
  client,
  {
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
  },
) {
  const { rows } = await client.query(
    `INSERT INTO products (
       company_id,
       category_id,
       sku,
       name,
       description,
       unit,
       purchase_price,
       selling_price,
       stock_quantity,
       min_stock_level,
       image_url,
       status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id,
               company_id,
               category_id,
               sku,
               name,
               description,
               unit,
               purchase_price,
               selling_price,
               stock_quantity,
               min_stock_level,
               image_url,
               status,
               created_at,
               updated_at`,
    [
      companyId,
      categoryId || null,
      sku,
      name,
      description || null,
      unit || 'pcs',
      purchasePrice,
      sellingPrice,
      stockQuantity,
      minStockLevel,
      imageUrl || null,
      status || 'active',
    ],
  );
  return rows[0];
}

export async function updateProductById(
  client,
  companyId,
  productId,
  {
    categoryId,
    sku,
    name,
    description,
    unit,
    purchasePrice,
    sellingPrice,
    minStockLevel,
    imageUrl,
    status,
  },
) {
  const { rows } = await client.query(
    `UPDATE products
     SET category_id = $1,
         sku = $2,
         name = $3,
         description = $4,
         unit = $5,
         purchase_price = $6,
         selling_price = $7,
         min_stock_level = $8,
         image_url = $9,
         status = $10
     WHERE id = $11
       AND company_id = $12
       AND deleted_at IS NULL
     RETURNING id,
               company_id,
               category_id,
               sku,
               name,
               description,
               unit,
               purchase_price,
               selling_price,
               stock_quantity,
               min_stock_level,
               image_url,
               status,
               created_at,
               updated_at`,
    [
      categoryId || null,
      sku,
      name,
      description || null,
      unit || 'pcs',
      purchasePrice,
      sellingPrice,
      minStockLevel,
      imageUrl || null,
      status || 'active',
      productId,
      companyId,
    ],
  );
  return rows[0] || null;
}

export async function updateProductStockBalance(client, companyId, productId, nextStockQuantity) {
  const { rows } = await client.query(
    `UPDATE products
     SET stock_quantity = $1
     WHERE id = $2
       AND company_id = $3
       AND deleted_at IS NULL
     RETURNING id,
               company_id,
               category_id,
               sku,
               name,
               unit,
               purchase_price,
               selling_price,
               stock_quantity,
               min_stock_level,
               status,
               updated_at`,
    [nextStockQuantity, productId, companyId],
  );
  return rows[0] || null;
}

export async function softDeleteProductById(client, companyId, productId) {
  const { rows } = await client.query(
    `UPDATE products
     SET deleted_at = NOW(),
         status = 'discontinued'
     WHERE id = $1
       AND company_id = $2
       AND deleted_at IS NULL
     RETURNING id, sku, name, status, deleted_at`,
    [productId, companyId],
  );
  return rows[0] || null;
}
