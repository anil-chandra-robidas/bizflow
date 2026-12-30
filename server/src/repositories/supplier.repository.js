import { query } from '../config/db.js';

const getRunner = (client) => client || { query };

export async function findSupplierById(companyId, supplierId, client = null, { forUpdate = false } = {}) {
  const runner = getRunner(client);
  const lock = forUpdate ? 'FOR UPDATE' : '';
  const { rows } = await runner.query(
    `SELECT * FROM suppliers
     WHERE id=$1 AND company_id=$2 AND deleted_at IS NULL ${lock}`,
    [supplierId, companyId],
  );
  return rows[0] || null;
}

export async function findSuppliers(companyId, params) {
  const conditions = ['s.company_id=$1', 's.deleted_at IS NULL'];
  const values = [companyId];
  if (params.search) {
    const n = values.length + 1;
    values.push(`%${params.search}%`);
    conditions.push(`(s.company_name ILIKE $${n} OR s.contact_person ILIKE $${n} OR s.email ILIKE $${n} OR s.phone ILIKE $${n})`);
  }
  if (params.status && params.status !== 'all') {
    values.push(params.status);
    conditions.push(`s.status=$${values.length}`);
  }
  const sortMap = {
    companyName: 'LOWER(s.company_name)',
    contactPerson: 'LOWER(s.contact_person)',
    outstanding: 'outstanding_payable',
    createdAt: 's.created_at',
  };
  const sort = sortMap[params.sortBy] || sortMap.companyName;
  const direction = params.sortOrder === 'desc' ? 'DESC' : 'ASC';
  const where = conditions.join(' AND ');
  const count = await query(
    `SELECT COUNT(*)::int AS total FROM suppliers s WHERE ${where}`,
    values,
  );
  values.push(params.limit, params.offset);
  const { rows } = await query(
    `SELECT s.*,
       COALESCE(SUM(CASE WHEN p.purchase_status<> 'cancelled' AND p.deleted_at IS NULL THEN p.grand_total ELSE 0 END),0)::numeric AS total_purchases,
       COALESCE(SUM(CASE WHEN p.purchase_status<> 'cancelled' AND p.deleted_at IS NULL THEN GREATEST(p.grand_total-p.paid_amount,0) ELSE 0 END),0)::numeric AS outstanding_payable,
       COUNT(p.id) FILTER (WHERE p.deleted_at IS NULL)::int AS purchase_count
     FROM suppliers s
     LEFT JOIN purchases p ON p.supplier_id=s.id AND p.company_id=s.company_id
     WHERE ${where}
     GROUP BY s.id
     ORDER BY ${sort} ${direction}, s.id ASC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  return { rows, total: count.rows[0].total };
}

export async function findSupplierDetail(companyId, supplierId) {
  const supplier = await findSupplierById(companyId, supplierId);
  if (!supplier) return null;
  const summary = await query(
    `SELECT
       COALESCE(SUM(CASE WHEN purchase_status<> 'cancelled' AND deleted_at IS NULL THEN grand_total ELSE 0 END),0)::numeric AS total_purchases,
       COALESCE(SUM(CASE WHEN purchase_status<> 'cancelled' AND deleted_at IS NULL THEN GREATEST(grand_total-paid_amount,0) ELSE 0 END),0)::numeric AS outstanding_payable,
       COUNT(*) FILTER (WHERE deleted_at IS NULL)::int AS purchase_count
     FROM purchases WHERE company_id=$1 AND supplier_id=$2`,
    [companyId, supplierId],
  );
  const history = await query(
    `SELECT id,po_number,order_date,grand_total,paid_amount,payment_status,purchase_status,created_at
     FROM purchases WHERE company_id=$1 AND supplier_id=$2 AND deleted_at IS NULL
     ORDER BY order_date DESC,id DESC LIMIT 20`,
    [companyId, supplierId],
  );
  return { supplier, summary: summary.rows[0], history: history.rows };
}

export async function insertSupplier(client, data) {
  const { rows } = await client.query(
    `INSERT INTO suppliers (company_id,company_name,contact_person,email,phone,address,tax_number,payment_terms,status,notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [data.companyId,data.companyName,data.contactPerson,data.email,data.phone,data.address,data.taxNumber,data.paymentTerms,data.status,data.notes],
  );
  return rows[0];
}

export async function updateSupplier(client, companyId, supplierId, data) {
  const { rows } = await client.query(
    `UPDATE suppliers SET company_name=$1,contact_person=$2,email=$3,phone=$4,address=$5,tax_number=$6,payment_terms=$7,status=$8,notes=$9,updated_at=NOW()
     WHERE id=$10 AND company_id=$11 AND deleted_at IS NULL RETURNING *`,
    [data.companyName,data.contactPerson,data.email,data.phone,data.address,data.taxNumber,data.paymentTerms,data.status,data.notes,supplierId,companyId],
  );
  return rows[0] || null;
}

export async function archiveSupplier(client, companyId, supplierId) {
  const { rows } = await client.query(
    `UPDATE suppliers SET deleted_at=NOW(),updated_at=NOW()
     WHERE id=$1 AND company_id=$2 AND deleted_at IS NULL RETURNING *`,
    [supplierId,companyId],
  );
  return rows[0] || null;
}
