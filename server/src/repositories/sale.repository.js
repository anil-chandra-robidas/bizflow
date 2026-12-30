import { query } from '../config/db.js';

const SORT_COLUMNS = {
  invoiceNumber: 'UPPER(s.invoice_number)',
  saleDate: 's.sale_date',
  customerName: 'LOWER(c.name)',
  grandTotal: 's.grand_total',
  paidAmount: 's.paid_amount',
  paymentStatus: 's.payment_status',
  orderStatus: 's.order_status',
  createdAt: 's.created_at',
};

export async function findSalesByCompany(
  companyId,
  {
    search = '',
    customerId = null,
    paymentStatus = 'all',
    orderStatus = 'all',
    startDate = null,
    endDate = null,
    sortBy = 'saleDate',
    sortOrder = 'desc',
    limit = 20,
    offset = 0,
  } = {},
) {
  const params = [companyId];
  const conditions = ['s.company_id = $1', 's.deleted_at IS NULL'];

  if (customerId) {
    params.push(customerId);
    conditions.push(`s.customer_id = $${params.length}`);
  }
  if (paymentStatus !== 'all') {
    params.push(paymentStatus);
    conditions.push(`s.payment_status = $${params.length}`);
  }
  if (orderStatus !== 'all') {
    params.push(orderStatus);
    conditions.push(`s.order_status = $${params.length}`);
  }
  if (startDate) {
    params.push(startDate);
    conditions.push(`s.sale_date >= $${params.length}::date`);
  }
  if (endDate) {
    params.push(endDate);
    conditions.push(`s.sale_date <= $${params.length}::date`);
  }
  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(`(s.invoice_number ILIKE ${p} OR c.name ILIKE ${p})`);
  }

  const whereClause = conditions.join(' AND ');
  const countResult = await query(
    `SELECT COUNT(*)::int AS total
     FROM sales s
     JOIN customers c ON c.id = s.customer_id AND c.company_id = s.company_id
     WHERE ${whereClause}`,
    params,
  );
  const total = countResult.rows[0]?.total || 0;
  const sortExpr = SORT_COLUMNS[sortBy] || SORT_COLUMNS.saleDate;
  const direction = sortOrder === 'desc' ? 'DESC' : 'ASC';
  params.push(limit, offset);

  const result = await query(
    `SELECT s.id,
            s.company_id,
            s.customer_id,
            c.name AS customer_name,
            c.email AS customer_email,
            s.invoice_number,
            s.sale_date,
            s.due_date,
            s.payment_terms,
            s.subtotal,
            s.discount_amount,
            s.tax_rate,
            s.tax_amount,
            s.grand_total,
            s.paid_amount,
            s.payment_status,
            s.order_status,
            s.notes,
            s.created_at,
            s.updated_at
     FROM sales s
     JOIN customers c
       ON c.id = s.customer_id
      AND c.company_id = s.company_id
     WHERE ${whereClause}
     ORDER BY ${sortExpr} ${direction}, s.id ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows: result.rows, total };
}

export async function findSalesOverview(companyId) {
  const { rows } = await query(
    `SELECT
       COALESCE(SUM(s.grand_total) FILTER (
         WHERE s.sale_date >= date_trunc('month', CURRENT_DATE)::date
           AND s.order_status <> 'cancelled'
       ), 0)::numeric AS gross_sales_mtd,
       COUNT(*) FILTER (
         WHERE s.sale_date >= date_trunc('month', CURRENT_DATE)::date
           AND s.order_status = 'completed'
       )::int AS completed_orders_mtd,
       COALESCE(SUM(s.grand_total) FILTER (
         WHERE s.order_status <> 'cancelled'
       ) / NULLIF(COUNT(*) FILTER (WHERE s.order_status <> 'cancelled'), 0), 0)::numeric AS average_order_value,
       COALESCE(SUM(GREATEST(s.grand_total - s.paid_amount, 0)) FILTER (
         WHERE s.order_status <> 'cancelled'
           AND s.payment_status IN ('pending', 'partial', 'overdue')
       ), 0)::numeric AS pending_receivables,
       COUNT(*) FILTER (
         WHERE s.order_status <> 'cancelled'
           AND s.payment_status IN ('pending', 'partial', 'overdue')
       )::int AS pending_invoice_count
     FROM sales s
     WHERE s.company_id = $1
       AND s.deleted_at IS NULL`,
    [companyId],
  );
  return rows[0];
}

export async function findSaleById(companyId, saleId, client = null, { forUpdate = false } = {}) {
  const runner = client || { query };
  const lockSql = forUpdate ? 'FOR UPDATE OF s' : '';
  const result = await runner.query(
    `SELECT s.*,
            c.name AS customer_name,
            c.email AS customer_email,
            c.phone AS customer_phone,
            c.billing_address AS customer_billing_address,
            c.payment_terms AS customer_payment_terms
     FROM sales s
     JOIN customers c
       ON c.id = s.customer_id
      AND c.company_id = s.company_id
     WHERE s.id = $1
       AND s.company_id = $2
       AND s.deleted_at IS NULL
     ${lockSql}
     LIMIT 1`,
    [saleId, companyId],
  );
  return result.rows[0] || null;
}

export async function findSaleItems(companyId, saleId, client = null) {
  const runner = client || { query };
  const result = await runner.query(
    `SELECT id, company_id, sale_id, product_id, product_name, sku,
            quantity, unit_price, discount_amount, line_total, created_at
     FROM sale_items
     WHERE sale_id = $1
       AND company_id = $2
     ORDER BY id ASC`,
    [saleId, companyId],
  );
  return result.rows;
}

export async function findSalePayments(companyId, saleId, client = null) {
  const runner = client || { query };
  const result = await runner.query(
    `SELECT id, payment_number, payment_type, amount, payment_method,
            payment_date, reference_number, status, notes, created_at
     FROM payments
     WHERE company_id = $1
       AND sale_id = $2
       AND status <> 'voided'
     ORDER BY payment_date DESC, id DESC`,
    [companyId, saleId],
  );
  return result.rows;
}

export async function insertSale(client, {
  companyId,
  customerId,
  userId,
  invoiceNumber,
  saleDate,
  dueDate,
  paymentTerms,
  subtotal,
  discountAmount,
  taxRate,
  taxAmount,
  grandTotal,
  paidAmount,
  paymentStatus,
  orderStatus,
  notes,
}) {
  const result = await client.query(
    `INSERT INTO sales (
       company_id, customer_id, created_by, invoice_number, sale_date, due_date,
       payment_terms, subtotal, discount_amount, tax_rate, tax_amount, grand_total,
       paid_amount, payment_status, order_status, notes
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
     RETURNING *`,
    [companyId, customerId, userId, invoiceNumber, saleDate, dueDate, paymentTerms,
      subtotal, discountAmount, taxRate, taxAmount, grandTotal, paidAmount,
      paymentStatus, orderStatus, notes],
  );
  return result.rows[0];
}

export async function insertSaleItem(client, {
  companyId,
  saleId,
  productId,
  productName,
  sku,
  quantity,
  unitPrice,
  discountAmount,
  lineTotal,
}) {
  const result = await client.query(
    `INSERT INTO sale_items (
       company_id, sale_id, product_id, product_name, sku,
       quantity, unit_price, discount_amount, line_total
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [companyId, saleId, productId, productName, sku, quantity,
      unitPrice, discountAmount, lineTotal],
  );
  return result.rows[0];
}

export async function updateSaleStockAndStatus(
  client,
  companyId,
  saleId,
  { paidAmount, paymentStatus },
) {
  const result = await client.query(
    `UPDATE sales
     SET paid_amount = $1,
         payment_status = $2,
         updated_at = NOW()
     WHERE id = $3
       AND company_id = $4
       AND deleted_at IS NULL
     RETURNING *`,
    [paidAmount, paymentStatus, saleId, companyId],
  );
  return result.rows[0] || null;
}

export async function updateSaleOrderStatus(client, companyId, saleId, orderStatus) {
  const result = await client.query(
    `UPDATE sales
     SET order_status = $1,
         updated_at = NOW()
     WHERE id = $2
       AND company_id = $3
       AND deleted_at IS NULL
     RETURNING *`,
    [orderStatus, saleId, companyId],
  );
  return result.rows[0] || null;
}

export async function insertPayment(client, {
  companyId,
  saleId,
  paymentNumber,
  amount,
  paymentMethod,
  referenceNumber,
  notes,
  userId,
}) {
  const result = await client.query(
    `INSERT INTO payments (
       company_id, payment_number, payment_type, sale_id, purchase_id,
       amount, payment_method, payment_date, reference_number, status, notes, recorded_by
     ) VALUES ($1,$2,'sale_receipt',$3,NULL,$4,$5,NOW(),$6,'completed',$7,$8)
     RETURNING *`,
    [companyId, paymentNumber, saleId, amount, paymentMethod,
      referenceNumber || null, notes || null, userId],
  );
  return result.rows[0];
}

export async function insertSaleIncome(client, {
  companyId,
  incomeNumber,
  title,
  sourceName,
  saleId,
  paymentId,
  amount,
  paymentMethod,
  referenceNumber,
  userId,
}) {
  const result = await client.query(
    `INSERT INTO income (
       company_id, income_number, category, title, source_name, sale_id,
       payment_id, amount, income_date, payment_method, reference_number,
       status, recorded_by
     ) VALUES ($1,$2,'Sales Revenue',$3,$4,$5,$6,$7,CURRENT_DATE,$8,$9,'received',$10)
     RETURNING *`,
    [companyId, incomeNumber, title, sourceName, saleId, paymentId, amount,
      paymentMethod, referenceNumber || null, userId],
  );
  return result.rows[0];
}
