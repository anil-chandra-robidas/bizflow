import { query } from '../config/db.js';

const EXPORT_ROW_LIMIT = 5000;

function bindDateRange(clauses, params, column, filters) {
  if (filters.startDate) {
    params.push(filters.startDate);
    clauses.push(`${column} >= $${params.length}::date`);
  }
  if (filters.endDate) {
    params.push(filters.endDate);
    clauses.push(`${column} <= $${params.length}::date`);
  }
}

function bindText(clauses, params, expression, value) {
  if (!value) return;
  params.push(`%${value}%`);
  clauses.push(`${expression} ILIKE $${params.length}`);
}

function salesConditions(companyId, filters, { paymentDate = false } = {}) {
  const params = [companyId];
  const clauses = ['s.company_id = $1', 's.deleted_at IS NULL'];
  bindDateRange(clauses, params, paymentDate ? 'p.payment_date::date' : 's.sale_date', filters);
  if (filters.orderStatus) {
    params.push(filters.orderStatus);
    clauses.push(`s.order_status = $${params.length}`);
  }
  if (filters.paymentStatus) {
    params.push(filters.paymentStatus);
    clauses.push(`s.payment_status = $${params.length}`);
  }
  bindText(clauses, params, 'c.name', filters.customer);
  if (filters.product) {
    params.push(`%${filters.product}%`);
    clauses.push(`EXISTS (
      SELECT 1 FROM sale_items filter_si
      WHERE filter_si.sale_id = s.id
        AND filter_si.company_id = s.company_id
        AND (filter_si.product_name ILIKE $${params.length}
          OR filter_si.sku ILIKE $${params.length})
    )`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    clauses.push(`(
      s.invoice_number ILIKE $${params.length}
      OR c.name ILIKE $${params.length}
      OR EXISTS (
        SELECT 1 FROM sale_items search_si
        WHERE search_si.sale_id = s.id
          AND search_si.company_id = s.company_id
          AND (search_si.product_name ILIKE $${params.length}
            OR search_si.sku ILIKE $${params.length})
      )
    )`);
  }
  return { params, where: clauses.join(' AND ') };
}

function purchaseConditions(companyId, filters) {
  const params = [companyId];
  const clauses = ['p.company_id = $1', 'p.deleted_at IS NULL'];
  bindDateRange(clauses, params, 'p.order_date', filters);
  if (filters.purchaseStatus) {
    params.push(filters.purchaseStatus);
    clauses.push(`p.purchase_status = $${params.length}`);
  }
  if (filters.paymentStatus) {
    params.push(filters.paymentStatus);
    clauses.push(`p.payment_status = $${params.length}`);
  }
  bindText(clauses, params, 's.company_name', filters.supplier);
  if (filters.product) {
    params.push(`%${filters.product}%`);
    clauses.push(`EXISTS (
      SELECT 1 FROM purchase_items filter_pi
      WHERE filter_pi.purchase_id = p.id
        AND filter_pi.company_id = p.company_id
        AND (filter_pi.product_name ILIKE $${params.length}
          OR filter_pi.sku ILIKE $${params.length})
    )`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    clauses.push(`(
      p.po_number ILIKE $${params.length}
      OR s.company_name ILIKE $${params.length}
      OR EXISTS (
        SELECT 1 FROM purchase_items search_pi
        WHERE search_pi.purchase_id = p.id
          AND search_pi.company_id = p.company_id
          AND (search_pi.product_name ILIKE $${params.length}
            OR search_pi.sku ILIKE $${params.length})
      )
    )`);
  }
  return { params, where: clauses.join(' AND ') };
}

function productConditions(companyId, filters) {
  const params = [companyId];
  const clauses = ['p.company_id = $1', 'p.deleted_at IS NULL', "p.status = 'active'"];
  if (filters.categoryId) {
    params.push(filters.categoryId);
    clauses.push(`p.category_id = $${params.length}`);
  }
  if (filters.product) {
    params.push(`%${filters.product}%`);
    clauses.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`);
  }
  return { params, where: clauses.join(' AND ') };
}

function movementConditions(companyId, filters) {
  const params = [companyId];
  const clauses = ['it.company_id = $1'];
  bindDateRange(clauses, params, 'it.created_at::date', filters);
  if (filters.movementType) {
    params.push(filters.movementType);
    clauses.push(`it.transaction_type = $${params.length}`);
  }
  if (filters.productId) {
    params.push(filters.productId);
    clauses.push(`it.product_id = $${params.length}`);
  }
  if (filters.categoryId) {
    params.push(filters.categoryId);
    clauses.push(`pr.category_id = $${params.length}`);
  }
  if (filters.product) {
    params.push(`%${filters.product}%`);
    clauses.push(`(pr.name ILIKE $${params.length} OR pr.sku ILIKE $${params.length})`);
  }
  return { params, where: clauses.join(' AND ') };
}

function financeConditions(companyId, filters) {
  const params = [companyId];
  const income = ['i.company_id = $1', 'i.deleted_at IS NULL'];
  const expenses = ['e.company_id = $1', 'e.deleted_at IS NULL'];
  bindDateRange(income, params, 'i.income_date', filters);
  bindDateRange(expenses, params, 'e.expense_date', filters);
  if (filters.entryStatus) {
    params.push(filters.entryStatus);
    income.push(`i.status = $${params.length}`);
    expenses.push(`e.status = $${params.length}`);
  }
  if (filters.category) {
    params.push(`%${filters.category}%`);
    income.push(`i.category ILIKE $${params.length}`);
    expenses.push(`e.category ILIKE $${params.length}`);
  }
  if (filters.paymentMethod) {
    params.push(filters.paymentMethod);
    income.push(`i.payment_method = $${params.length}`);
    expenses.push(`e.payment_method = $${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    income.push(`(i.income_number ILIKE $${params.length} OR i.title ILIKE $${params.length} OR i.source_name ILIKE $${params.length})`);
    expenses.push(`(e.expense_number ILIKE $${params.length} OR e.title ILIKE $${params.length} OR e.vendor_name ILIKE $${params.length})`);
  }
  return {
    params,
    incomeWhere: income.join(' AND '),
    expenseWhere: expenses.join(' AND '),
  };
}

export async function findReportCompany(companyId) {
  const { rows } = await query(
    `SELECT id, name, logo_url, currency_code
     FROM companies
     WHERE id = $1 AND deleted_at IS NULL`,
    [companyId],
  );
  return rows[0] || null;
}

export async function findReportsOverview(companyId, filters) {
  const params = [companyId, filters.startDate, filters.endDate];
  const { rows } = await query(
    `SELECT
       (SELECT COUNT(*)::int FROM sales s
        WHERE s.company_id = $1 AND s.deleted_at IS NULL
          AND s.order_status <> 'cancelled'
          AND ($2::date IS NULL OR s.sale_date >= $2::date)
          AND ($3::date IS NULL OR s.sale_date <= $3::date)) AS sales_order_count,
       (SELECT COALESCE(SUM(s.grand_total), 0)::numeric FROM sales s
        WHERE s.company_id = $1 AND s.deleted_at IS NULL
          AND s.order_status <> 'cancelled'
          AND ($2::date IS NULL OR s.sale_date >= $2::date)
          AND ($3::date IS NULL OR s.sale_date <= $3::date)) AS gross_sales,
       (SELECT COUNT(*)::int FROM purchases p
        WHERE p.company_id = $1 AND p.deleted_at IS NULL
          AND p.purchase_status <> 'cancelled'
          AND ($2::date IS NULL OR p.order_date >= $2::date)
          AND ($3::date IS NULL OR p.order_date <= $3::date)) AS purchase_order_count,
       (SELECT COALESCE(SUM(p.grand_total), 0)::numeric FROM purchases p
        WHERE p.company_id = $1 AND p.deleted_at IS NULL
          AND p.purchase_status <> 'cancelled'
          AND ($2::date IS NULL OR p.order_date >= $2::date)
          AND ($3::date IS NULL OR p.order_date <= $3::date)) AS purchase_amount,
       (SELECT COALESCE(SUM(p.stock_quantity), 0)::bigint FROM products p
        WHERE p.company_id = $1 AND p.deleted_at IS NULL AND p.status = 'active') AS current_inventory_quantity,
       (SELECT COUNT(*)::int FROM products p
        WHERE p.company_id = $1 AND p.deleted_at IS NULL AND p.status = 'active'
          AND p.stock_quantity <= p.min_stock_level) AS low_stock_product_count,
       (SELECT COALESCE(SUM(i.amount), 0)::numeric FROM income i
        WHERE i.company_id = $1 AND i.deleted_at IS NULL AND i.status = 'received'
          AND ($2::date IS NULL OR i.income_date >= $2::date)
          AND ($3::date IS NULL OR i.income_date <= $3::date)) AS received_income,
       (SELECT COALESCE(SUM(e.amount), 0)::numeric FROM expenses e
        WHERE e.company_id = $1 AND e.deleted_at IS NULL AND e.status = 'paid'
          AND ($2::date IS NULL OR e.expense_date >= $2::date)
          AND ($3::date IS NULL OR e.expense_date <= $3::date)) AS paid_expenses`,
    params,
  );
  return rows[0];
}

export async function findSalesReport(companyId, filters) {
  const base = salesConditions(companyId, filters);
  const payment = salesConditions(companyId, filters, { paymentDate: true });
  const paymentFilter = payment.where
    .replace('s.company_id = $1 AND s.deleted_at IS NULL', '')
    .trim()
    .replace(/^AND\s+/, '');
  const paymentFilterSql = paymentFilter ? `AND ${paymentFilter}` : '';
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;
  const count = await query(
    `SELECT COUNT(*)::int AS total
     FROM sales s JOIN customers c ON c.id = s.customer_id AND c.company_id = s.company_id
     WHERE ${base.where}`,
    base.params,
  );
  const summary = await query(
    `SELECT COUNT(*) FILTER (WHERE s.order_status <> 'cancelled')::int AS order_count,
            COUNT(*) FILTER (WHERE s.order_status = 'cancelled')::int AS cancelled_order_count,
            COALESCE(SUM(s.grand_total) FILTER (WHERE s.order_status <> 'cancelled'), 0)::numeric AS gross_sales,
            COALESCE(SUM(GREATEST(s.grand_total - s.paid_amount, 0))
              FILTER (WHERE s.order_status <> 'cancelled'), 0)::numeric AS current_outstanding
     FROM sales s JOIN customers c ON c.id = s.customer_id AND c.company_id = s.company_id
     WHERE ${base.where}`,
    base.params,
  );
  const receipts = await query(
    `SELECT COALESCE(SUM(p.amount), 0)::numeric AS received_payments
     FROM payments p
     JOIN sales s ON s.id = p.sale_id AND s.company_id = p.company_id
     JOIN customers c ON c.id = s.customer_id AND c.company_id = s.company_id
     WHERE p.company_id = $1 AND p.payment_type = 'sale_receipt' AND p.status = 'completed'
       AND s.deleted_at IS NULL AND s.order_status <> 'cancelled'
       ${paymentFilterSql}`,
    payment.params,
  );
  const refunds = await query(
    `SELECT COALESCE(SUM(p.amount), 0)::numeric AS refunds
     FROM payments p
     JOIN sales s ON s.id = p.sale_id AND s.company_id = p.company_id
     JOIN customers c ON c.id = s.customer_id AND c.company_id = s.company_id
     WHERE p.company_id = $1 AND p.payment_type = 'sale_refund' AND p.status = 'completed'
       AND s.deleted_at IS NULL
       ${paymentFilterSql}`,
    payment.params,
  );
  const rowsParams = [...base.params, limit, offset];
  const rows = await query(
    `SELECT s.id, s.invoice_number, s.sale_date, s.grand_total, s.paid_amount,
            GREATEST(s.grand_total - s.paid_amount, 0)::numeric AS current_outstanding,
            s.payment_status, s.order_status, c.id AS customer_id, c.name AS customer_name
     FROM sales s JOIN customers c ON c.id = s.customer_id AND c.company_id = s.company_id
     WHERE ${base.where}
     ORDER BY s.sale_date DESC, s.id DESC
     LIMIT $${rowsParams.length - 1} OFFSET $${rowsParams.length}`,
    rowsParams,
  );
  const customerSummary = await query(
    `SELECT c.id AS customer_id, c.name AS customer_name,
            COUNT(*) FILTER (WHERE s.order_status <> 'cancelled')::int AS order_count,
            COALESCE(SUM(s.grand_total) FILTER (WHERE s.order_status <> 'cancelled'), 0)::numeric AS gross_sales
     FROM sales s JOIN customers c ON c.id = s.customer_id AND c.company_id = s.company_id
     WHERE ${base.where}
     GROUP BY c.id, c.name
     ORDER BY gross_sales DESC, c.name ASC
     LIMIT 10`,
    base.params,
  );
  const productSummary = await query(
    `SELECT si.product_id, COALESCE(MAX(pr.name), MAX(si.product_name)) AS product_name,
            COALESCE(MAX(pr.sku), MAX(si.sku)) AS sku,
            SUM(si.quantity)::bigint AS units_sold,
            SUM(si.line_total)::numeric AS gross_sales
     FROM sale_items si
     JOIN sales s ON s.id = si.sale_id AND s.company_id = si.company_id
     JOIN customers c ON c.id = s.customer_id AND c.company_id = s.company_id
     LEFT JOIN products pr ON pr.id = si.product_id AND pr.company_id = si.company_id
     WHERE ${base.where} AND s.order_status <> 'cancelled'
     GROUP BY si.product_id
     ORDER BY gross_sales DESC, product_name ASC
     LIMIT 10`,
    base.params,
  );
  const trendFilters = {
    ...filters,
    startDate: filters.trendStartDate,
    endDate: filters.trendEndDate,
  };
  const trendBase = salesConditions(companyId, trendFilters);
  const trendPayment = salesConditions(companyId, trendFilters, { paymentDate: true });
  const trend = await query(
    `WITH order_totals AS (
       SELECT date_trunc('${filters.granularity}', s.sale_date)::date AS period,
              SUM(s.grand_total)::numeric AS gross_sales
       FROM sales s
       JOIN customers c ON c.id = s.customer_id AND c.company_id = s.company_id
       WHERE ${trendBase.where} AND s.order_status <> 'cancelled'
       GROUP BY 1
     ), receipt_totals AS (
       SELECT date_trunc('${filters.granularity}', p.payment_date)::date AS period,
              SUM(p.amount)::numeric AS received_payments
       FROM payments p
       JOIN sales s ON s.id = p.sale_id AND s.company_id = p.company_id
       JOIN customers c ON c.id = s.customer_id AND c.company_id = s.company_id
       WHERE p.company_id = $1 AND p.payment_type = 'sale_receipt' AND p.status = 'completed'
         AND ${trendPayment.where} AND s.order_status <> 'cancelled'
       GROUP BY 1
     )
     SELECT COALESCE(o.period, r.period) AS period,
            COALESCE(o.gross_sales, 0)::numeric AS gross_sales,
            COALESCE(r.received_payments, 0)::numeric AS received_payments
     FROM order_totals o FULL OUTER JOIN receipt_totals r USING (period)
     ORDER BY period`,
    trendBase.params,
  );
  return {
    total: Number(count.rows[0].total),
    summary: { ...summary.rows[0], ...receipts.rows[0], ...refunds.rows[0] },
    rows: rows.rows,
    customers: customerSummary.rows,
    products: productSummary.rows,
    trend: trend.rows,
  };
}

export async function findPurchasesReport(companyId, filters) {
  const base = purchaseConditions(companyId, filters);
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;
  const count = await query(
    `SELECT COUNT(*)::int AS total
     FROM purchases p JOIN suppliers s ON s.id = p.supplier_id AND s.company_id = p.company_id
     WHERE ${base.where}`,
    base.params,
  );
  const summary = await query(
    `SELECT COUNT(*) FILTER (WHERE p.purchase_status <> 'cancelled')::int AS order_count,
            COUNT(*) FILTER (WHERE p.purchase_status = 'cancelled')::int AS cancelled_order_count,
            COALESCE(SUM(p.grand_total) FILTER (WHERE p.purchase_status <> 'cancelled'), 0)::numeric AS purchase_amount,
            COALESCE(SUM(p.paid_amount) FILTER (WHERE p.purchase_status <> 'cancelled'), 0)::numeric AS current_paid_amount,
            COALESCE(SUM(GREATEST(p.grand_total - p.paid_amount, 0))
              FILTER (WHERE p.purchase_status <> 'cancelled'), 0)::numeric AS current_outstanding
     FROM purchases p JOIN suppliers s ON s.id = p.supplier_id AND s.company_id = p.company_id
     WHERE ${base.where}`,
    base.params,
  );
  const rowsParams = [...base.params, limit, offset];
  const rows = await query(
    `SELECT p.id, p.po_number, p.order_date, p.grand_total, p.paid_amount,
            GREATEST(p.grand_total - p.paid_amount, 0)::numeric AS current_outstanding,
            p.payment_status, p.purchase_status, s.id AS supplier_id,
            s.company_name AS supplier_name
     FROM purchases p JOIN suppliers s ON s.id = p.supplier_id AND s.company_id = p.company_id
     WHERE ${base.where}
     ORDER BY p.order_date DESC, p.id DESC
     LIMIT $${rowsParams.length - 1} OFFSET $${rowsParams.length}`,
    rowsParams,
  );
  const suppliers = await query(
    `SELECT s.id AS supplier_id, s.company_name AS supplier_name,
            COUNT(*) FILTER (WHERE p.purchase_status <> 'cancelled')::int AS order_count,
            COALESCE(SUM(p.grand_total) FILTER (WHERE p.purchase_status <> 'cancelled'), 0)::numeric AS purchase_amount
     FROM purchases p JOIN suppliers s ON s.id = p.supplier_id AND s.company_id = p.company_id
     WHERE ${base.where}
     GROUP BY s.id, s.company_name
     ORDER BY purchase_amount DESC, s.company_name ASC
     LIMIT 10`,
    base.params,
  );
  const products = await query(
    `SELECT pi.product_id, COALESCE(MAX(pr.name), MAX(pi.product_name)) AS product_name,
            COALESCE(MAX(pr.sku), MAX(pi.sku)) AS sku,
            SUM(pi.quantity)::bigint AS units_ordered,
            SUM(pi.line_total)::numeric AS purchase_amount
     FROM purchase_items pi
     JOIN purchases p ON p.id = pi.purchase_id AND p.company_id = pi.company_id
     JOIN suppliers s ON s.id = p.supplier_id AND s.company_id = p.company_id
     LEFT JOIN products pr ON pr.id = pi.product_id AND pr.company_id = pi.company_id
     WHERE ${base.where} AND p.purchase_status <> 'cancelled'
     GROUP BY pi.product_id
     ORDER BY purchase_amount DESC, product_name ASC
     LIMIT 10`,
    base.params,
  );
  const trend = await query(
    `SELECT date_trunc('${filters.granularity}', p.order_date)::date AS period,
            COUNT(*) FILTER (WHERE p.purchase_status <> 'cancelled')::int AS order_count,
            COALESCE(SUM(p.grand_total) FILTER (WHERE p.purchase_status <> 'cancelled'), 0)::numeric AS purchase_amount
     FROM purchases p
     JOIN suppliers s ON s.id = p.supplier_id AND s.company_id = p.company_id
     WHERE ${base.where}
     GROUP BY 1 ORDER BY 1`,
    base.params,
  );
  return {
    total: Number(count.rows[0].total),
    summary: summary.rows[0],
    rows: rows.rows,
    suppliers: suppliers.rows,
    products: products.rows,
    trend: trend.rows,
  };
}

export async function findInventoryReport(companyId, filters) {
  const products = productConditions(companyId, filters);
  const movement = movementConditions(companyId, filters);
  const current = await query(
    `SELECT COUNT(*)::int AS product_count,
            COALESCE(SUM(p.stock_quantity), 0)::bigint AS current_quantity,
            COUNT(*) FILTER (WHERE p.stock_quantity > 0 AND p.stock_quantity <= p.min_stock_level)::int AS low_stock_count,
            COUNT(*) FILTER (WHERE p.stock_quantity = 0)::int AS out_of_stock_count
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id AND c.company_id = p.company_id
     WHERE ${products.where}`,
    products.params,
  );
  const movementSummary = await query(
    `SELECT COALESCE(SUM(GREATEST(it.quantity_change, 0)), 0)::bigint AS stock_in_quantity,
            COALESCE(SUM(GREATEST(-it.quantity_change, 0)), 0)::bigint AS stock_out_quantity,
            COUNT(*) FILTER (WHERE it.transaction_type IN ('adjustment_in','adjustment_out'))::int AS adjustment_count
     FROM inventory_transactions it
     JOIN products pr ON pr.id = it.product_id AND pr.company_id = it.company_id
     LEFT JOIN categories c ON c.id = pr.category_id AND c.company_id = pr.company_id
     WHERE ${movement.where}`,
    movement.params,
  );
  const trendFilters = {
    ...filters,
    startDate: filters.trendStartDate,
    endDate: filters.trendEndDate,
  };
  const movementTrend = movementConditions(companyId, trendFilters);
  const trend = await query(
    `SELECT date_trunc('${filters.granularity}', it.created_at)::date AS period,
            COALESCE(SUM(GREATEST(it.quantity_change, 0)), 0)::bigint AS stock_in_quantity,
            COALESCE(SUM(GREATEST(-it.quantity_change, 0)), 0)::bigint AS stock_out_quantity
     FROM inventory_transactions it
     JOIN products pr ON pr.id = it.product_id AND pr.company_id = it.company_id
     LEFT JOIN categories c ON c.id = pr.category_id AND c.company_id = pr.company_id
     WHERE ${movementTrend.where}
     GROUP BY 1 ORDER BY 1`,
    movementTrend.params,
  );
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;
  const count = await query(
    `SELECT COUNT(*)::int AS total
     FROM inventory_transactions it
     JOIN products pr ON pr.id = it.product_id AND pr.company_id = it.company_id
     LEFT JOIN categories c ON c.id = pr.category_id AND c.company_id = pr.company_id
     WHERE ${movement.where}`,
    movement.params,
  );
  const rowsParams = [...movement.params, limit, offset];
  const rows = await query(
    `SELECT it.id, it.product_id, pr.name AS product_name, pr.sku,
            c.name AS category_name, it.transaction_type, it.quantity_change,
            it.quantity_before, it.quantity_after, it.reference_type,
            it.reference_id, it.reference_code, it.created_at
     FROM inventory_transactions it
     JOIN products pr ON pr.id = it.product_id AND pr.company_id = it.company_id
     LEFT JOIN categories c ON c.id = pr.category_id AND c.company_id = pr.company_id
     WHERE ${movement.where}
     ORDER BY it.created_at DESC, it.id DESC
     LIMIT $${rowsParams.length - 1} OFFSET $${rowsParams.length}`,
    rowsParams,
  );
  const lowStock = await query(
    `SELECT p.id, p.sku, p.name, p.stock_quantity, p.min_stock_level,
            p.unit, c.name AS category_name
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id AND c.company_id = p.company_id
     WHERE ${products.where}
       AND p.stock_quantity > 0
       AND p.stock_quantity <= p.min_stock_level
     ORDER BY p.stock_quantity ASC, p.name ASC
     LIMIT 100`,
    products.params,
  );
  const outOfStock = await query(
    `SELECT p.id, p.sku, p.name, p.stock_quantity, p.min_stock_level,
            p.unit, c.name AS category_name
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id AND c.company_id = p.company_id
     WHERE ${products.where} AND p.stock_quantity = 0
     ORDER BY p.name ASC
     LIMIT 100`,
    products.params,
  );
  return {
    total: Number(count.rows[0].total),
    summary: { ...current.rows[0], ...movementSummary.rows[0] },
    rows: rows.rows,
    lowStock: lowStock.rows,
    outOfStock: outOfStock.rows,
    trend: trend.rows,
  };
}

export async function findCustomersReport(companyId, filters) {
  const params = [companyId, filters.startDate, filters.endDate];
  const clauses = [
    'c.company_id = $1',
    'c.deleted_at IS NULL',
    '($2::date IS NULL OR $2::date <= $3::date)',
  ];
  if (filters.customer) {
    bindText(clauses, params, 'c.name', filters.customer);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    clauses.push(`(c.name ILIKE $${params.length} OR c.email ILIKE $${params.length} OR c.phone ILIKE $${params.length})`);
  }
  const saleClauses = [
    's.company_id = c.company_id',
    's.customer_id = c.id',
    's.deleted_at IS NULL',
    "s.order_status <> 'cancelled'",
    '($2::date IS NULL OR s.sale_date >= $2::date)',
    '($3::date IS NULL OR s.sale_date <= $3::date)',
  ];
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;
  const count = await query(
    `SELECT COUNT(*)::int AS total FROM customers c WHERE ${clauses.join(' AND ')}`,
    params,
  );
  const summary = await query(
    `WITH selected_customers AS (
       SELECT c.id, c.company_id FROM customers c WHERE ${clauses.join(' AND ')}
     ), customer_sales AS (
       SELECT s.customer_id, COUNT(*)::int AS order_count,
              SUM(s.grand_total)::numeric AS gross_sales,
              SUM(GREATEST(s.grand_total - s.paid_amount, 0))::numeric AS current_outstanding
       FROM sales s
       JOIN selected_customers sc ON sc.id = s.customer_id AND sc.company_id = s.company_id
       WHERE s.deleted_at IS NULL AND s.order_status <> 'cancelled'
         AND ($2::date IS NULL OR s.sale_date >= $2::date)
         AND ($3::date IS NULL OR s.sale_date <= $3::date)
       GROUP BY s.customer_id
     ), customer_receipts AS (
       SELECT paid_sale.customer_id, SUM(pay.amount)::numeric AS received_payments
       FROM payments pay
       JOIN sales paid_sale ON paid_sale.id = pay.sale_id AND paid_sale.company_id = pay.company_id
       JOIN selected_customers sc ON sc.id = paid_sale.customer_id AND sc.company_id = paid_sale.company_id
       WHERE pay.company_id = $1 AND paid_sale.deleted_at IS NULL
         AND paid_sale.order_status <> 'cancelled'
         AND pay.payment_type = 'sale_receipt' AND pay.status = 'completed'
         AND ($2::date IS NULL OR pay.payment_date::date >= $2::date)
         AND ($3::date IS NULL OR pay.payment_date::date <= $3::date)
       GROUP BY paid_sale.customer_id
     )
     SELECT (SELECT COUNT(*)::int FROM selected_customers) AS customer_count,
            COALESCE(SUM(cs.order_count), 0)::int AS total_orders,
            COALESCE(SUM(cs.gross_sales), 0)::numeric AS gross_sales,
            COALESCE(SUM(cr.received_payments), 0)::numeric AS received_payments,
            COALESCE(SUM(cs.current_outstanding), 0)::numeric AS current_outstanding
     FROM selected_customers sc
     LEFT JOIN customer_sales cs ON cs.customer_id = sc.id
     LEFT JOIN customer_receipts cr ON cr.customer_id = sc.id`,
    params,
  );
  const rowsParams = [...params, limit, offset];
  const rows = await query(
    `SELECT c.id, c.name, c.email, c.phone, c.status,
            COUNT(s.id)::int AS total_orders,
            COALESCE(SUM(s.grand_total), 0)::numeric AS gross_sales,
            COALESCE(SUM(GREATEST(s.grand_total - s.paid_amount, 0)), 0)::numeric AS current_outstanding,
            MAX(s.sale_date) AS last_purchase_in_range,
            (SELECT MAX(s_all.sale_date) FROM sales s_all
             WHERE s_all.company_id = c.company_id AND s_all.customer_id = c.id
               AND s_all.deleted_at IS NULL AND s_all.order_status <> 'cancelled') AS last_purchase_date,
            (SELECT COALESCE(SUM(pay.amount), 0)::numeric
             FROM payments pay
             JOIN sales paid_sale ON paid_sale.id = pay.sale_id AND paid_sale.company_id = pay.company_id
             WHERE pay.company_id = c.company_id AND paid_sale.customer_id = c.id
               AND paid_sale.deleted_at IS NULL AND paid_sale.order_status <> 'cancelled'
               AND pay.payment_type = 'sale_receipt' AND pay.status = 'completed'
               AND ($2::date IS NULL OR pay.payment_date::date >= $2::date)
               AND ($3::date IS NULL OR pay.payment_date::date <= $3::date)
            ) AS received_payments
     FROM customers c
     LEFT JOIN sales s ON ${saleClauses.join(' AND ')}
     WHERE ${clauses.join(' AND ')}
     GROUP BY c.id, c.company_id
     ORDER BY gross_sales DESC, c.name ASC
     LIMIT $${rowsParams.length - 1} OFFSET $${rowsParams.length}`,
    rowsParams,
  );
  const topCustomers = await query(
    `SELECT c.id AS customer_id, c.name AS customer_name,
            COALESCE(SUM(s.grand_total), 0)::numeric AS gross_sales,
            COUNT(s.id)::int AS total_orders
     FROM customers c
     LEFT JOIN sales s ON ${saleClauses.join(' AND ')}
     WHERE ${clauses.join(' AND ')}
     GROUP BY c.id
     ORDER BY gross_sales DESC, c.name ASC
     LIMIT 10`,
    params,
  );
  return {
    total: Number(count.rows[0].total),
    summary: summary.rows[0],
    rows: rows.rows,
    topCustomers: topCustomers.rows,
  };
}

export async function findFinanceReport(companyId, filters) {
  const conditions = financeConditions(companyId, filters);
  const summary = await query(
    `SELECT
       COALESCE((SELECT SUM(i.amount) FROM income i WHERE ${conditions.incomeWhere} AND i.status = 'received'), 0)::numeric AS received_income,
       COALESCE((SELECT SUM(i.amount) FROM income i WHERE ${conditions.incomeWhere} AND i.status = 'pending'), 0)::numeric AS pending_income,
       COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE ${conditions.expenseWhere} AND e.status = 'paid'), 0)::numeric AS paid_expenses,
       COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE ${conditions.expenseWhere} AND e.status = 'pending'), 0)::numeric AS pending_expenses,
       COALESCE((SELECT SUM(i.amount) FROM income i WHERE ${conditions.incomeWhere}), 0)::numeric AS all_income,
       COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE ${conditions.expenseWhere}), 0)::numeric AS all_expenses`,
    conditions.params,
  );
  const categories = await query(
    `(SELECT category, 'income'::text AS entry_type, status, SUM(amount)::numeric AS total
      FROM income i WHERE ${conditions.incomeWhere} AND status <> 'cancelled'
      GROUP BY category, status)
     UNION ALL
     (SELECT category, 'expense'::text AS entry_type, status, SUM(amount)::numeric AS total
      FROM expenses e WHERE ${conditions.expenseWhere} AND status <> 'cancelled'
      GROUP BY category, status)
     ORDER BY entry_type, category, status`,
    conditions.params,
  );
  const monthly = await query(
    `(SELECT date_trunc('${filters.granularity}', i.income_date)::date AS period,
             'income'::text AS entry_type,
             SUM(i.amount) FILTER (WHERE i.status = 'received')::numeric AS received,
             SUM(i.amount) FILTER (WHERE i.status = 'pending')::numeric AS pending
      FROM income i WHERE ${conditions.incomeWhere} AND i.status <> 'cancelled'
      GROUP BY 1)
     UNION ALL
     (SELECT date_trunc('${filters.granularity}', e.expense_date)::date AS period,
             'expense'::text AS entry_type,
             SUM(e.amount) FILTER (WHERE e.status = 'paid')::numeric AS paid,
             SUM(e.amount) FILTER (WHERE e.status = 'pending')::numeric AS pending
      FROM expenses e WHERE ${conditions.expenseWhere} AND e.status <> 'cancelled'
      GROUP BY 1)
     ORDER BY period, entry_type`,
    conditions.params,
  );
  const methods = await query(
    `(SELECT payment_method, 'income'::text AS entry_type, status, SUM(amount)::numeric AS total
      FROM income i WHERE ${conditions.incomeWhere} AND status <> 'cancelled'
      GROUP BY payment_method, status)
     UNION ALL
     (SELECT payment_method, 'expense'::text AS entry_type, status, SUM(amount)::numeric AS total
      FROM expenses e WHERE ${conditions.expenseWhere} AND status <> 'cancelled'
      GROUP BY payment_method, status)
     ORDER BY entry_type, payment_method, status`,
    conditions.params,
  );
  const count = await query(
    `SELECT
       (SELECT COUNT(*) FROM income i WHERE ${conditions.incomeWhere}) +
       (SELECT COUNT(*) FROM expenses e WHERE ${conditions.expenseWhere}) AS total`,
    conditions.params,
  );
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;
  const rowsParams = [...conditions.params, limit, offset];
  const rows = await query(
    `SELECT * FROM (
       SELECT i.id, 'income'::text AS entry_type, i.income_number AS entry_number,
              i.category, i.title, i.source_name AS party_name, i.amount,
              i.income_date AS entry_date, i.payment_method, i.status,
              CASE WHEN i.sale_id IS NOT NULL OR i.payment_id IS NOT NULL THEN 'source' ELSE 'manual' END AS source_type
       FROM income i WHERE ${conditions.incomeWhere}
       UNION ALL
       SELECT e.id, 'expense'::text AS entry_type, e.expense_number AS entry_number,
              e.category, e.title, e.vendor_name AS party_name, e.amount,
              e.expense_date AS entry_date, e.payment_method, e.status,
              CASE WHEN e.supplier_id IS NOT NULL OR e.payment_id IS NOT NULL THEN 'source' ELSE 'manual' END AS source_type
       FROM expenses e WHERE ${conditions.expenseWhere}
     ) entries
     ORDER BY entry_date DESC, id DESC, entry_type ASC
     LIMIT $${rowsParams.length - 1} OFFSET $${rowsParams.length}`,
    rowsParams,
  );
  return {
    total: Number(count.rows[0].total),
    summary: summary.rows[0],
    categories: categories.rows,
    monthly: monthly.rows,
    paymentMethods: methods.rows,
    rows: rows.rows,
  };
}

export async function findReportCategories(companyId) {
  const { rows } = await query(
    `SELECT id, name FROM categories
     WHERE company_id = $1 AND deleted_at IS NULL
     ORDER BY name ASC LIMIT 500`,
    [companyId],
  );
  return rows;
}

export { EXPORT_ROW_LIMIT };
