import { query } from '../config/db.js';

const SORT_COLUMNS = {
  name: 'LOWER(c.name)',
  code: 'UPPER(c.code)',
  productCount: 'COUNT(p.id)',
  status: 'c.status',
  createdAt: 'c.created_at',
};

function getRunner(client) {
  return client || { query };
}

export async function findCategoriesByCompany(
  companyId,
  { search = '', status = 'all', sortBy = 'name', sortOrder = 'asc', limit = 20, offset = 0 } = {},
) {
  const conditions = ['c.company_id = $1', 'c.deleted_at IS NULL'];
  const params = [companyId];

  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`c.status = $${params.length}`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    conditions.push(`(c.name ILIKE $${params.length} OR c.code ILIKE $${params.length})`);
  }

  const whereClause = conditions.join(' AND ');
  const sortExpr = SORT_COLUMNS[sortBy] || SORT_COLUMNS.name;
  const direction = sortOrder === 'desc' ? 'DESC' : 'ASC';

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM categories c
    WHERE ${whereClause}
  `;
  const countRes = await query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  const dataParams = [...params, limit, offset];
  const dataSql = `
    SELECT c.id,
           c.company_id,
           c.name,
           c.code,
           c.description,
           c.status,
           c.created_at,
           c.updated_at,
           COUNT(p.id)::int AS product_count
    FROM categories c
    LEFT JOIN products p
      ON p.category_id = c.id
     AND p.company_id = c.company_id
     AND p.deleted_at IS NULL
    WHERE ${whereClause}
    GROUP BY c.id
    ORDER BY ${sortExpr} ${direction}, c.id ASC
    LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}
  `;

  const { rows } = await query(dataSql, dataParams);
  return { rows, total };
}

export async function findCategoryById(
  companyId,
  categoryId,
  client = null,
  { forUpdate = false, forShare = false } = {},
) {
  const runner = getRunner(client);

  if (forUpdate || forShare) {
    const lockClause = forUpdate ? 'FOR UPDATE' : 'FOR SHARE';
    const { rows } = await runner.query(
      `SELECT id,
              company_id,
              name,
              code,
              description,
              status,
              created_at,
              updated_at
       FROM categories
       WHERE id = $1
         AND company_id = $2
         AND deleted_at IS NULL
       ${lockClause}`,
      [categoryId, companyId],
    );
    return rows[0] || null;
  }

  const { rows } = await runner.query(
    `SELECT c.id,
            c.company_id,
            c.name,
            c.code,
            c.description,
            c.status,
            c.created_at,
            c.updated_at,
            COUNT(p.id)::int AS product_count
     FROM categories c
     LEFT JOIN products p
       ON p.category_id = c.id
      AND p.company_id = c.company_id
      AND p.deleted_at IS NULL
     WHERE c.id = $1
       AND c.company_id = $2
       AND c.deleted_at IS NULL
     GROUP BY c.id
     LIMIT 1`,
    [categoryId, companyId],
  );
  return rows[0] || null;
}

export async function findCategoryConflict(
  companyId,
  { name, code, excludeId = null },
  client = null,
) {
  const runner = getRunner(client);
  const params = [companyId, name, code];
  let excludeSql = '';
  if (excludeId) {
    params.push(excludeId);
    excludeSql = `AND id <> $${params.length}`;
  }

  const { rows } = await runner.query(
    `SELECT id, name, code
     FROM categories
     WHERE company_id = $1
       AND deleted_at IS NULL
       AND (LOWER(name) = LOWER($2) OR UPPER(code) = UPPER($3))
       ${excludeSql}
     LIMIT 1`,
    params,
  );
  return rows[0] || null;
}

export async function insertCategory(client, { companyId, name, code, description, status }) {
  const { rows } = await client.query(
    `INSERT INTO categories (company_id, name, code, description, status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, company_id, name, code, description, status, created_at, updated_at`,
    [companyId, name, code, description || null, status || 'active'],
  );
  return rows[0];
}

export async function updateCategoryById(
  client,
  companyId,
  categoryId,
  { name, code, description, status },
) {
  const { rows } = await client.query(
    `UPDATE categories
     SET name = $1,
         code = $2,
         description = $3,
         status = $4
     WHERE id = $5
       AND company_id = $6
       AND deleted_at IS NULL
     RETURNING id, company_id, name, code, description, status, created_at, updated_at`,
    [name, code, description || null, status || 'active', categoryId, companyId],
  );
  return rows[0] || null;
}

export async function countActiveProductsInCategory(client, companyId, categoryId) {
  const runner = getRunner(client);
  const { rows } = await runner.query(
    `SELECT COUNT(*)::int AS product_count
     FROM products
     WHERE company_id = $1
       AND category_id = $2
       AND deleted_at IS NULL`,
    [companyId, categoryId],
  );
  return rows[0]?.product_count || 0;
}

export async function softDeleteCategoryById(client, companyId, categoryId) {
  const { rows } = await client.query(
    `UPDATE categories
     SET deleted_at = NOW(),
         status = 'inactive'
     WHERE id = $1
       AND company_id = $2
       AND deleted_at IS NULL
     RETURNING id, company_id, name, code, status, deleted_at`,
    [categoryId, companyId],
  );
  return rows[0] || null;
}
