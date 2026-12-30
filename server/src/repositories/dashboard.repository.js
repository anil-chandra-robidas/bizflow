import { query } from '../config/db.js';

export async function findCompanyDashboardMeta(companyId) {
  const { rows } = await query(
    `SELECT id,
            name,
            slug,
            currency_code,
            default_tax_rate,
            timezone,
            notification_preferences
     FROM companies
     WHERE id = $1
       AND deleted_at IS NULL
     LIMIT 1`,
    [companyId],
  );
  return rows[0] || null;
}

export async function findIncomeAndExpenseTotals(companyId, startDate, endDate) {
  const { rows } = await query(
    `SELECT
       (SELECT COALESCE(SUM(amount), 0)
        FROM income
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND status = 'received'
          AND ($2::date IS NULL OR income_date >= $2::date)
          AND ($3::date IS NULL OR income_date <= $3::date)) AS total_revenue,
       (SELECT COUNT(*)::int
        FROM income
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND status = 'received'
          AND ($2::date IS NULL OR income_date >= $2::date)
          AND ($3::date IS NULL OR income_date <= $3::date)) AS revenue_entry_count,
       (SELECT COALESCE(SUM(amount), 0)
        FROM expenses
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND status = 'paid'
          AND ($2::date IS NULL OR expense_date >= $2::date)
          AND ($3::date IS NULL OR expense_date <= $3::date)) AS total_expenses,
       (SELECT COUNT(*)::int
        FROM expenses
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND status = 'paid'
          AND ($2::date IS NULL OR expense_date >= $2::date)
          AND ($3::date IS NULL OR expense_date <= $3::date)) AS expense_entry_count`,
    [companyId, startDate, endDate],
  );
  return rows[0];
}

export async function findSalesSummaryTotals(companyId, startDate, endDate) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS total_sales_count,
            COALESCE(SUM(grand_total), 0) AS total_sales_amount,
            COALESCE(SUM(paid_amount), 0) AS total_paid_amount,
            COALESCE(SUM(grand_total - paid_amount), 0) AS pending_receivables,
            COUNT(*) FILTER (WHERE payment_status = 'overdue')::int AS overdue_sales_count
     FROM sales
     WHERE company_id = $1
       AND deleted_at IS NULL
       AND order_status <> 'cancelled'
       AND ($2::date IS NULL OR sale_date >= $2::date)
       AND ($3::date IS NULL OR sale_date <= $3::date)`,
    [companyId, startDate, endDate],
  );
  return rows[0];
}

export async function findCatalogAndCustomerCounts(companyId, startDate, endDate) {
  const { rows } = await query(
    `SELECT
       (SELECT COUNT(*)::int
        FROM products
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND status = 'active') AS total_products_count,
       (SELECT COUNT(*)::int
        FROM products
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND status = 'active'
          AND stock_quantity <= min_stock_level) AS low_stock_count,
       (SELECT COUNT(*)::int
        FROM products
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND status = 'active'
          AND stock_quantity = 0) AS out_of_stock_count,
       (SELECT COUNT(*)::int
        FROM customers
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND status = 'active') AS total_customers_count,
       (SELECT COUNT(*)::int
        FROM customers
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND status = 'active'
          AND ($2::date IS NULL OR created_at::date >= $2::date)
          AND ($3::date IS NULL OR created_at::date <= $3::date)) AS new_customers_count`,
    [companyId, startDate, endDate],
  );
  return rows[0];
}

export async function findLowStockProducts(companyId, limit = 5) {
  const { rows } = await query(
    `SELECT p.id,
            p.sku,
            p.name,
            p.stock_quantity,
            p.min_stock_level,
            p.unit,
            c.name AS category_name
     FROM products p
     LEFT JOIN categories c
       ON c.id = p.category_id
      AND c.company_id = p.company_id
     WHERE p.company_id = $1
       AND p.deleted_at IS NULL
       AND p.status = 'active'
       AND p.stock_quantity <= p.min_stock_level
     ORDER BY p.stock_quantity ASC, p.min_stock_level DESC, p.id ASC
     LIMIT $2`,
    [companyId, limit],
  );
  return rows;
}

export async function findTopSellingProducts(companyId, startDate, endDate, limit = 5) {
  const { rows } = await query(
    `SELECT p.id,
            p.sku,
            p.name,
            SUM(si.quantity)::int AS units_sold,
            COALESCE(SUM(si.line_total), 0) AS total_revenue
     FROM sale_items si
     JOIN sales s
       ON s.id = si.sale_id
      AND s.company_id = si.company_id
     JOIN products p
       ON p.id = si.product_id
      AND p.company_id = si.company_id
     WHERE si.company_id = $1
       AND s.deleted_at IS NULL
       AND s.order_status <> 'cancelled'
       AND p.deleted_at IS NULL
       AND ($2::date IS NULL OR s.sale_date >= $2::date)
       AND ($3::date IS NULL OR s.sale_date <= $3::date)
     GROUP BY p.id, p.sku, p.name
     ORDER BY units_sold DESC, total_revenue DESC, p.id ASC
     LIMIT $4`,
    [companyId, startDate, endDate, limit],
  );
  return rows;
}

export async function findRecentOrders(companyId, startDate, endDate, limit = 5) {
  const { rows } = await query(
    `SELECT s.id,
            s.invoice_number,
            s.sale_date,
            s.grand_total,
            s.paid_amount,
            s.payment_status,
            s.order_status,
            c.id AS customer_id,
            c.name AS customer_name
     FROM sales s
     JOIN customers c
       ON c.id = s.customer_id
      AND c.company_id = s.company_id
     WHERE s.company_id = $1
       AND s.deleted_at IS NULL
       AND ($2::date IS NULL OR s.sale_date >= $2::date)
       AND ($3::date IS NULL OR s.sale_date <= $3::date)
     ORDER BY s.sale_date DESC, s.created_at DESC, s.id DESC
     LIMIT $4`,
    [companyId, startDate, endDate, limit],
  );
  return rows;
}

export async function findRecentFinancialTransactions(companyId, startDate, endDate, limit = 8) {
  const { rows } = await query(
    `SELECT txn.id,
            txn.transaction_number,
            txn.direction,
            txn.category,
            txn.title,
            txn.party_name,
            txn.amount,
            txn.transaction_date,
            txn.payment_method,
            txn.status,
            txn.created_at
     FROM (
       SELECT id,
              income_number AS transaction_number,
              'credit'::text AS direction,
              category,
              title,
              source_name AS party_name,
              amount,
              income_date AS transaction_date,
              payment_method,
              status,
              created_at
       FROM income
       WHERE company_id = $1
         AND deleted_at IS NULL
         AND status = 'received'
         AND ($2::date IS NULL OR income_date >= $2::date)
         AND ($3::date IS NULL OR income_date <= $3::date)
       UNION ALL
       SELECT id,
              expense_number AS transaction_number,
              'debit'::text AS direction,
              category,
              title,
              vendor_name AS party_name,
              amount,
              expense_date AS transaction_date,
              payment_method,
              status,
              created_at
       FROM expenses
       WHERE company_id = $1
         AND deleted_at IS NULL
         AND status = 'paid'
         AND ($2::date IS NULL OR expense_date >= $2::date)
         AND ($3::date IS NULL OR expense_date <= $3::date)
     ) txn
     ORDER BY txn.transaction_date DESC, txn.created_at DESC, txn.id DESC
     LIMIT $4`,
    [companyId, startDate, endDate, limit],
  );
  return rows;
}

export async function findMonthlyRevenueVsExpenses(companyId, chartStartDate, chartEndDate) {
  const { rows } = await query(
    `WITH months AS (
       SELECT generate_series(
         date_trunc('month', $2::date),
         date_trunc('month', $3::date),
         interval '1 month'
       )::date AS month_start
     ),
     monthly_income AS (
       SELECT date_trunc('month', income_date)::date AS month_start,
              COALESCE(SUM(amount), 0) AS revenue
       FROM income
       WHERE company_id = $1
         AND deleted_at IS NULL
         AND status = 'received'
         AND income_date >= date_trunc('month', $2::date)::date
         AND income_date < (date_trunc('month', $3::date) + interval '1 month')::date
       GROUP BY 1
     ),
     monthly_expenses AS (
       SELECT date_trunc('month', expense_date)::date AS month_start,
              COALESCE(SUM(amount), 0) AS expenses
       FROM expenses
       WHERE company_id = $1
         AND deleted_at IS NULL
         AND status = 'paid'
         AND expense_date >= date_trunc('month', $2::date)::date
         AND expense_date < (date_trunc('month', $3::date) + interval '1 month')::date
       GROUP BY 1
     )
     SELECT TO_CHAR(m.month_start, 'YYYY-MM') AS month_key,
            TO_CHAR(m.month_start, 'Mon') AS label,
            TO_CHAR(m.month_start, 'Mon YYYY') AS full_label,
            COALESCE(mi.revenue, 0) AS revenue,
            COALESCE(me.expenses, 0) AS expenses
     FROM months m
     LEFT JOIN monthly_income mi ON mi.month_start = m.month_start
     LEFT JOIN monthly_expenses me ON me.month_start = m.month_start
     ORDER BY m.month_start ASC`,
    [companyId, chartStartDate, chartEndDate],
  );
  return rows;
}

export async function findSalesTrend(companyId, startDate, endDate, granularity = 'month') {
  if (granularity === 'day') {
    const { rows } = await query(
      `WITH days AS (
         SELECT generate_series($2::date, $3::date, interval '1 day')::date AS day_date
       ),
       daily_sales AS (
         SELECT sale_date AS day_date,
                COUNT(*)::int AS order_count,
                COALESCE(SUM(grand_total), 0) AS sales_amount,
                COALESCE(SUM(paid_amount), 0) AS paid_amount
         FROM sales
         WHERE company_id = $1
           AND deleted_at IS NULL
           AND order_status <> 'cancelled'
           AND sale_date BETWEEN $2::date AND $3::date
         GROUP BY sale_date
       )
       SELECT TO_CHAR(d.day_date, 'YYYY-MM-DD') AS date_key,
              TO_CHAR(d.day_date, 'Mon DD') AS label,
              TO_CHAR(d.day_date, 'Mon DD, YYYY') AS full_label,
              COALESCE(ds.order_count, 0) AS order_count,
              COALESCE(ds.sales_amount, 0) AS sales_amount,
              COALESCE(ds.paid_amount, 0) AS paid_amount
       FROM days d
       LEFT JOIN daily_sales ds ON ds.day_date = d.day_date
       ORDER BY d.day_date ASC`,
      [companyId, startDate, endDate],
    );
    return rows;
  }

  const { rows } = await query(
    `WITH months AS (
       SELECT generate_series(
         date_trunc('month', $2::date),
         date_trunc('month', $3::date),
         interval '1 month'
       )::date AS month_start
     ),
     monthly_sales AS (
       SELECT date_trunc('month', sale_date)::date AS month_start,
              COUNT(*)::int AS order_count,
              COALESCE(SUM(grand_total), 0) AS sales_amount,
              COALESCE(SUM(paid_amount), 0) AS paid_amount
       FROM sales
       WHERE company_id = $1
         AND deleted_at IS NULL
         AND order_status <> 'cancelled'
         AND sale_date >= date_trunc('month', $2::date)::date
         AND sale_date < (date_trunc('month', $3::date) + interval '1 month')::date
       GROUP BY 1
     )
     SELECT TO_CHAR(m.month_start, 'YYYY-MM') AS date_key,
            TO_CHAR(m.month_start, 'Mon') AS label,
            TO_CHAR(m.month_start, 'Mon YYYY') AS full_label,
            COALESCE(ms.order_count, 0) AS order_count,
            COALESCE(ms.sales_amount, 0) AS sales_amount,
            COALESCE(ms.paid_amount, 0) AS paid_amount
     FROM months m
     LEFT JOIN monthly_sales ms ON ms.month_start = m.month_start
     ORDER BY m.month_start ASC`,
    [companyId, startDate, endDate],
  );
  return rows;
}

export async function findSalesByCategory(companyId, startDate, endDate) {
  const { rows } = await query(
    `SELECT COALESCE(c.id, 0) AS category_id,
            COALESCE(c.name, 'Uncategorized') AS category_name,
            COALESCE(SUM(si.line_total), 0) AS revenue,
            COALESCE(SUM(si.quantity), 0)::int AS units_sold
     FROM sale_items si
     JOIN sales s
       ON s.id = si.sale_id
      AND s.company_id = si.company_id
     JOIN products p
       ON p.id = si.product_id
      AND p.company_id = si.company_id
     LEFT JOIN categories c
       ON c.id = p.category_id
      AND c.company_id = p.company_id
      AND c.deleted_at IS NULL
     WHERE si.company_id = $1
       AND s.deleted_at IS NULL
       AND s.order_status <> 'cancelled'
       AND ($2::date IS NULL OR s.sale_date >= $2::date)
       AND ($3::date IS NULL OR s.sale_date <= $3::date)
     GROUP BY COALESCE(c.id, 0), COALESCE(c.name, 'Uncategorized')
     ORDER BY revenue DESC, category_name ASC`,
    [companyId, startDate, endDate],
  );
  return rows;
}

export async function findRecentActivities(companyId, limit = 10) {
  const { rows } = await query(
    `SELECT al.id,
            al.action,
            al.entity_type,
            al.entity_id,
            al.description,
            al.new_values,
            al.created_at,
            u.id AS actor_id,
            u.full_name AS actor_name
     FROM activity_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = $1
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT $2`,
    [companyId, limit],
  );
  return rows;
}

export async function findOverdueSalesAlerts(companyId, limit = 5) {
  const { rows } = await query(
    `SELECT s.id,
            s.invoice_number,
            s.due_date,
            s.grand_total,
            s.paid_amount,
            c.name AS customer_name
     FROM sales s
     JOIN customers c
       ON c.id = s.customer_id
      AND c.company_id = s.company_id
     WHERE s.company_id = $1
       AND s.deleted_at IS NULL
       AND s.order_status <> 'cancelled'
       AND s.payment_status = 'overdue'
     ORDER BY s.due_date ASC NULLS LAST, s.id DESC
     LIMIT $2`,
    [companyId, limit],
  );
  return rows;
}

export async function searchCompanyProducts(companyId, term, limit = 5) {
  const pattern = `%${term}%`;
  const { rows } = await query(
    `SELECT id, sku, name, stock_quantity, selling_price, status
     FROM products
     WHERE company_id = $1
       AND deleted_at IS NULL
       AND (name ILIKE $2 OR sku ILIKE $2)
     ORDER BY name ASC
     LIMIT $3`,
    [companyId, pattern, limit],
  );
  return rows;
}

export async function searchCompanyCustomers(companyId, term, limit = 5) {
  const pattern = `%${term}%`;
  const { rows } = await query(
    `SELECT id, name, email, contact_person, status
     FROM customers
     WHERE company_id = $1
       AND deleted_at IS NULL
       AND (name ILIKE $2 OR COALESCE(email, '') ILIKE $2 OR COALESCE(contact_person, '') ILIKE $2)
     ORDER BY name ASC
     LIMIT $3`,
    [companyId, pattern, limit],
  );
  return rows;
}

export async function searchCompanySales(companyId, term, limit = 5) {
  const pattern = `%${term}%`;
  const { rows } = await query(
    `SELECT s.id, s.invoice_number, s.grand_total, s.payment_status, s.sale_date, c.name AS customer_name
     FROM sales s
     JOIN customers c
       ON c.id = s.customer_id
      AND c.company_id = s.company_id
     WHERE s.company_id = $1
       AND s.deleted_at IS NULL
       AND (s.invoice_number ILIKE $2 OR c.name ILIKE $2)
     ORDER BY s.sale_date DESC, s.id DESC
     LIMIT $3`,
    [companyId, pattern, limit],
  );
  return rows;
}
