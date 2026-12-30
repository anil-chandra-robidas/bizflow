import { query } from '../config/db.js';

const SORT_COLUMNS = {
  name: 'LOWER(c.name)',
  email: 'LOWER(COALESCE(c.email, \'\'))',
  orderCount: 'COALESCE(sa.order_count, 0)',
  totalSpent: 'COALESCE(sa.total_spent, 0)',
  outstandingBalance: 'COALESCE(sa.outstanding_balance, 0)',
  status: 'c.status',
  createdAt: 'c.created_at',
};

function getRunner(client) {
  return client || { query };
}

export async function findCustomersByCompany(
  companyId,
  {
    search = '',
    status = 'all',
    sortBy = 'name',
    sortOrder = 'asc',
    limit = 20,
    offset = 0,
  } = {},
) {
  const params = [companyId];
  const conditions = ['c.company_id = $1', 'c.deleted_at IS NULL'];

  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`c.status = $${params.length}`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(c.name ILIKE ${p} OR c.contact_person ILIKE ${p} OR c.email ILIKE ${p} OR c.phone ILIKE ${p})`,
    );
  }

  const whereClause = conditions.join(' AND ');
  const countResult = await query(
    `SELECT COUNT(*)::int AS total
     FROM customers c
     WHERE ${whereClause}`,
    params,
  );
  const total = countResult.rows[0]?.total || 0;

  const sortExpr = SORT_COLUMNS[sortBy] || SORT_COLUMNS.name;
  const direction = sortOrder === 'desc' ? 'DESC' : 'ASC';
  params.push(limit, offset);

  const result = await query(
    `WITH sales_aggregate AS (
       SELECT s.customer_id,
              s.company_id,
              COUNT(*)::int AS order_count,
              COALESCE(SUM(s.grand_total), 0)::numeric AS total_spent,
              COALESCE(SUM(GREATEST(s.grand_total - s.paid_amount, 0)), 0)::numeric AS outstanding_balance
       FROM sales s
       WHERE s.company_id = $1
         AND s.deleted_at IS NULL
         AND s.order_status <> 'cancelled'
         AND s.payment_status <> 'refunded'
       GROUP BY s.customer_id, s.company_id
     )
     SELECT c.id,
            c.company_id,
            c.name,
            c.contact_person,
            c.email,
            c.phone,
            c.billing_address,
            c.shipping_address,
            c.tax_number,
            c.payment_terms,
            c.credit_limit,
            c.status,
            c.notes,
            c.created_at,
            c.updated_at,
            COALESCE(sa.order_count, 0)::int AS order_count,
            COALESCE(sa.total_spent, 0)::numeric AS total_spent,
            COALESCE(sa.outstanding_balance, 0)::numeric AS outstanding_balance
     FROM customers c
     LEFT JOIN sales_aggregate sa
       ON sa.customer_id = c.id
      AND sa.company_id = c.company_id
     WHERE ${whereClause}
     ORDER BY ${sortExpr} ${direction}, c.id ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return { rows: result.rows, total };
}

export async function findCustomerById(
  companyId,
  customerId,
  client = null,
  { forUpdate = false } = {},
) {
  const runner = getRunner(client);
  if (forUpdate) {
    const result = await runner.query(
      `SELECT *
       FROM customers
       WHERE id = $1
         AND company_id = $2
         AND deleted_at IS NULL
       FOR UPDATE`,
      [customerId, companyId],
    );
    return result.rows[0] || null;
  }

  const result = await runner.query(
    `WITH sales_summary AS (
       SELECT s.customer_id,
              COUNT(*)::int AS order_count,
              COALESCE(SUM(s.grand_total), 0)::numeric AS total_spent,
              COALESCE(SUM(GREATEST(s.grand_total - s.paid_amount, 0)), 0)::numeric AS outstanding_balance
       FROM sales s
       WHERE s.company_id = $2
         AND s.customer_id = $1
         AND s.deleted_at IS NULL
         AND s.order_status <> 'cancelled'
         AND s.payment_status <> 'refunded'
       GROUP BY s.customer_id
     )
     SELECT c.*,
            COALESCE(ss.order_count, 0)::int AS order_count,
            COALESCE(ss.total_spent, 0)::numeric AS total_spent,
            COALESCE(ss.outstanding_balance, 0)::numeric AS outstanding_balance
     FROM customers c
     LEFT JOIN sales_summary ss ON ss.customer_id = c.id
     WHERE c.id = $1
       AND c.company_id = $2
       AND c.deleted_at IS NULL
     LIMIT 1`,
    [customerId, companyId],
  );
  return result.rows[0] || null;
}

export async function findRecentSalesByCustomer(companyId, customerId, limit = 20) {
  const { rows } = await query(
    `SELECT id,
            invoice_number,
            sale_date,
            grand_total,
            paid_amount,
            payment_status,
            order_status
     FROM sales
     WHERE company_id = $1
       AND customer_id = $2
       AND deleted_at IS NULL
     ORDER BY sale_date DESC, id DESC
     LIMIT $3`,
    [companyId, customerId, limit],
  );
  return rows;
}

export async function findCustomerByActiveEmail(
  companyId,
  email,
  { excludeId = null } = {},
  client = null,
) {
  if (!email) return null;
  const runner = getRunner(client);
  const params = [companyId, email.toLowerCase()];
  let excludeSql = '';
  if (excludeId) {
    params.push(excludeId);
    excludeSql = `AND id <> $${params.length}`;
  }
  const { rows } = await runner.query(
    `SELECT id, name, email
     FROM customers
     WHERE company_id = $1
       AND deleted_at IS NULL
       AND LOWER(email) = LOWER($2)
       ${excludeSql}
     LIMIT 1`,
    params,
  );
  return rows[0] || null;
}

export async function insertCustomer(client, payload) {
  const { rows } = await client.query(
    `INSERT INTO customers (
       company_id, name, contact_person, email, phone,
       billing_address, shipping_address, tax_number,
       payment_terms, credit_limit, status, notes
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING *`,
    [
      payload.companyId,
      payload.name,
      payload.contactPerson,
      payload.email,
      payload.phone,
      payload.billingAddress,
      payload.shippingAddress,
      payload.taxNumber,
      payload.paymentTerms,
      payload.creditLimit,
      payload.status,
      payload.notes,
    ],
  );
  return rows[0];
}

export async function updateCustomerById(client, companyId, customerId, payload) {
  const { rows } = await client.query(
    `UPDATE customers
     SET name = $1,
         contact_person = $2,
         email = $3,
         phone = $4,
         billing_address = $5,
         shipping_address = $6,
         tax_number = $7,
         payment_terms = $8,
         credit_limit = $9,
         status = $10,
         notes = $11,
         updated_at = NOW()
     WHERE id = $12
       AND company_id = $13
       AND deleted_at IS NULL
     RETURNING *`,
    [
      payload.name,
      payload.contactPerson,
      payload.email,
      payload.phone,
      payload.billingAddress,
      payload.shippingAddress,
      payload.taxNumber,
      payload.paymentTerms,
      payload.creditLimit,
      payload.status,
      payload.notes,
      customerId,
      companyId,
    ],
  );
  return rows[0] || null;
}

export async function softDeleteCustomerById(client, companyId, customerId) {
  const { rows } = await client.query(
    `UPDATE customers
     SET deleted_at = NOW(),
         status = 'inactive',
         updated_at = NOW()
     WHERE id = $1
       AND company_id = $2
       AND deleted_at IS NULL
     RETURNING id, company_id, name, status, deleted_at`,
    [customerId, companyId],
  );
  return rows[0] || null;
}
