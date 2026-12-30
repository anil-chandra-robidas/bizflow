import { query } from '../config/db.js';

const INCOME_SORT_COLUMNS = {
  incomeDate: 'i.income_date',
  incomeNumber: 'UPPER(i.income_number)',
  amount: 'i.amount',
  category: 'LOWER(i.category)',
  status: 'i.status',
  createdAt: 'i.created_at',
};

const EXPENSE_SORT_COLUMNS = {
  expenseDate: 'e.expense_date',
  expenseNumber: 'UPPER(e.expense_number)',
  amount: 'e.amount',
  category: 'LOWER(e.category)',
  status: 'e.status',
  createdAt: 'e.created_at',
};

export async function findIncomeByCompany(
  companyId,
  {
    search = '',
    category = '',
    status = 'all',
    paymentMethod = 'all',
    startDate = null,
    endDate = null,
    sortBy = 'incomeDate',
    sortOrder = 'desc',
    limit = 20,
    offset = 0,
  } = {},
) {
  const params = [companyId];
  const conditions = ['i.company_id = $1', 'i.deleted_at IS NULL'];
  if (category) {
    params.push(category);
    conditions.push(`LOWER(i.category) = LOWER($${params.length})`);
  }
  if (status !== 'all') {
    params.push(status);
    conditions.push(`i.status = $${params.length}`);
  }
  if (paymentMethod !== 'all') {
    params.push(paymentMethod);
    conditions.push(`i.payment_method = $${params.length}`);
  }
  if (startDate) {
    params.push(startDate);
    conditions.push(`i.income_date >= $${params.length}::date`);
  }
  if (endDate) {
    params.push(endDate);
    conditions.push(`i.income_date <= $${params.length}::date`);
  }
  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(`(i.income_number ILIKE ${p} OR i.title ILIKE ${p} OR i.source_name ILIKE ${p} OR i.category ILIKE ${p})`);
  }
  const where = conditions.join(' AND ');
  const count = await query(`SELECT COUNT(*)::int AS total FROM income i WHERE ${where}`, params);
  const sort = INCOME_SORT_COLUMNS[sortBy] || INCOME_SORT_COLUMNS.incomeDate;
  const direction = sortOrder === 'asc' ? 'ASC' : 'DESC';
  params.push(limit, offset);
  const result = await query(
    `SELECT i.*,
            CASE WHEN i.sale_id IS NOT NULL THEN 'sales'
                 WHEN i.payment_id IS NOT NULL THEN 'payment'
                 ELSE 'manual' END AS source_type
     FROM income i
     WHERE ${where}
     ORDER BY ${sort} ${direction}, i.id ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows: result.rows, total: count.rows[0]?.total || 0 };
}

export async function findExpensesByCompany(
  companyId,
  {
    search = '',
    category = '',
    status = 'all',
    paymentMethod = 'all',
    startDate = null,
    endDate = null,
    sortBy = 'expenseDate',
    sortOrder = 'desc',
    limit = 20,
    offset = 0,
  } = {},
) {
  const params = [companyId];
  const conditions = ['e.company_id = $1', 'e.deleted_at IS NULL'];
  if (category) {
    params.push(category);
    conditions.push(`LOWER(e.category) = LOWER($${params.length})`);
  }
  if (status !== 'all') {
    params.push(status);
    conditions.push(`e.status = $${params.length}`);
  }
  if (paymentMethod !== 'all') {
    params.push(paymentMethod);
    conditions.push(`e.payment_method = $${params.length}`);
  }
  if (startDate) {
    params.push(startDate);
    conditions.push(`e.expense_date >= $${params.length}::date`);
  }
  if (endDate) {
    params.push(endDate);
    conditions.push(`e.expense_date <= $${params.length}::date`);
  }
  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(`(e.expense_number ILIKE ${p} OR e.title ILIKE ${p} OR e.vendor_name ILIKE ${p} OR e.category ILIKE ${p})`);
  }
  const where = conditions.join(' AND ');
  const count = await query(`SELECT COUNT(*)::int AS total FROM expenses e WHERE ${where}`, params);
  const sort = EXPENSE_SORT_COLUMNS[sortBy] || EXPENSE_SORT_COLUMNS.expenseDate;
  const direction = sortOrder === 'asc' ? 'ASC' : 'DESC';
  params.push(limit, offset);
  const result = await query(
    `SELECT e.*,
            CASE WHEN e.supplier_id IS NOT NULL OR e.payment_id IS NOT NULL THEN 'source'
                 ELSE 'manual' END AS source_type
     FROM expenses e
     WHERE ${where}
     ORDER BY ${sort} ${direction}, e.id ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows: result.rows, total: count.rows[0]?.total || 0 };
}

export async function findIncomeById(companyId, incomeId, client = null) {
  const runner = client || { query };
  const result = await runner.query(
    `SELECT i.*,
            CASE WHEN i.sale_id IS NOT NULL THEN 'sales'
                 WHEN i.payment_id IS NOT NULL THEN 'payment'
                 ELSE 'manual' END AS source_type
     FROM income i
     WHERE i.id = $1 AND i.company_id = $2 AND i.deleted_at IS NULL
     LIMIT 1`,
    [incomeId, companyId],
  );
  return result.rows[0] || null;
}

export async function findExpenseById(companyId, expenseId, client = null) {
  const runner = client || { query };
  const result = await runner.query(
    `SELECT e.*,
            CASE WHEN e.supplier_id IS NOT NULL OR e.payment_id IS NOT NULL THEN 'source'
                 ELSE 'manual' END AS source_type
     FROM expenses e
     WHERE e.id = $1 AND e.company_id = $2 AND e.deleted_at IS NULL
     LIMIT 1`,
    [expenseId, companyId],
  );
  return result.rows[0] || null;
}

export async function insertIncome(client, values) {
  const result = await client.query(
    `INSERT INTO income (
       company_id, income_number, category, title, source_name, sale_id,
       payment_id, amount, income_date, payment_method, reference_number,
       status, notes, recorded_by
     ) VALUES ($1,$2,$3,$4,$5,NULL,NULL,$6,$7,$8,$9,$10,$11,$12)
     RETURNING *`,
    [
      values.companyId, values.incomeNumber, values.category, values.title,
      values.sourceName, values.amount, values.incomeDate, values.paymentMethod,
      values.referenceNumber, values.status, values.notes, values.userId,
    ],
  );
  return result.rows[0];
}

export async function insertExpense(client, values) {
  const result = await client.query(
    `INSERT INTO expenses (
       company_id, expense_number, category, title, vendor_name, supplier_id,
       payment_id, amount, expense_date, payment_method, reference_number,
       status, notes, recorded_by
     ) VALUES ($1,$2,$3,$4,$5,NULL,NULL,$6,$7,$8,$9,$10,$11,$12)
     RETURNING *`,
    [
      values.companyId, values.expenseNumber, values.category, values.title,
      values.vendorName, values.amount, values.expenseDate, values.paymentMethod,
      values.referenceNumber, values.status, values.notes, values.userId,
    ],
  );
  return result.rows[0];
}

export async function findFinanceOverview(companyId) {
  const [summary, incomeMonthly, expenseMonthly, categories, paymentMethods] = await Promise.all([
    query(
      `WITH income_mtd AS (
         SELECT COALESCE(SUM(amount),0)::numeric AS total
         FROM income
         WHERE company_id=$1 AND deleted_at IS NULL
           AND status='received'
           AND income_date>=date_trunc('month',CURRENT_DATE)::date
       ), expense_mtd AS (
         SELECT COALESCE(SUM(amount),0)::numeric AS total
         FROM expenses
         WHERE company_id=$1 AND deleted_at IS NULL
           AND status='paid'
           AND expense_date>=date_trunc('month',CURRENT_DATE)::date
       ), sales_outstanding AS (
         SELECT COALESCE(SUM(GREATEST(grand_total-paid_amount,0)),0)::numeric AS total
         FROM sales
         WHERE company_id=$1 AND deleted_at IS NULL
           AND order_status<> 'cancelled'
           AND payment_status IN ('pending','partial','overdue')
       ), purchase_outstanding AS (
         SELECT COALESCE(SUM(GREATEST(grand_total-paid_amount,0)),0)::numeric AS total
         FROM purchases
         WHERE company_id=$1 AND deleted_at IS NULL
           AND purchase_status<> 'cancelled'
           AND payment_status IN ('pending','partial','overdue')
       )
       SELECT income_mtd.total AS income_mtd,
              expense_mtd.total AS expense_mtd,
              income_mtd.total-expense_mtd.total AS recorded_net_movement,
              sales_outstanding.total AS sales_outstanding,
              purchase_outstanding.total AS purchase_outstanding
       FROM income_mtd,expense_mtd,sales_outstanding,purchase_outstanding`,
      [companyId],
    ),
    query(
      `SELECT to_char(income_date,'YYYY-MM') AS month,
              COALESCE(SUM(amount) FILTER (WHERE status='received'),0)::numeric AS income
       FROM income
       WHERE company_id=$1 AND deleted_at IS NULL
         AND income_date >= (date_trunc('month',CURRENT_DATE)-interval '11 months')::date
       GROUP BY to_char(income_date,'YYYY-MM')
       ORDER BY month`,
      [companyId],
    ),
    query(
      `SELECT to_char(expense_date,'YYYY-MM') AS month,
              COALESCE(SUM(amount) FILTER (WHERE status='paid'),0)::numeric AS expense
       FROM expenses
       WHERE company_id=$1 AND deleted_at IS NULL
         AND expense_date >= (date_trunc('month',CURRENT_DATE)-interval '11 months')::date
       GROUP BY to_char(expense_date,'YYYY-MM')
       ORDER BY month`,
      [companyId],
    ),
    query(
      `(SELECT category,'income' AS entry_type,SUM(amount)::numeric AS total
        FROM income
        WHERE company_id=$1 AND deleted_at IS NULL AND status='received'
          AND income_date>=date_trunc('month',CURRENT_DATE)::date
        GROUP BY category)
       UNION ALL
       (SELECT category,'expense' AS entry_type,SUM(amount)::numeric AS total
        FROM expenses
        WHERE company_id=$1 AND deleted_at IS NULL AND status='paid'
          AND expense_date>=date_trunc('month',CURRENT_DATE)::date
        GROUP BY category)
       ORDER BY entry_type,category`,
      [companyId],
    ),
    query(
      `(SELECT payment_method,'income' AS entry_type,SUM(amount)::numeric AS total
        FROM income
        WHERE company_id=$1 AND deleted_at IS NULL AND status='received'
          AND income_date>=date_trunc('month',CURRENT_DATE)::date
        GROUP BY payment_method)
       UNION ALL
       (SELECT payment_method,'expense' AS entry_type,SUM(amount)::numeric AS total
        FROM expenses
        WHERE company_id=$1 AND deleted_at IS NULL AND status='paid'
          AND expense_date>=date_trunc('month',CURRENT_DATE)::date
        GROUP BY payment_method)
       ORDER BY entry_type,payment_method`,
      [companyId],
    ),
  ]);
  return {
    summary: summary.rows[0],
    monthlyIncome: incomeMonthly.rows,
    monthlyExpenses: expenseMonthly.rows,
    categoryTotals: categories.rows,
    paymentMethodBreakdown: paymentMethods.rows,
  };
}
