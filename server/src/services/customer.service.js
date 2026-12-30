import { withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import {
  findCustomerByActiveEmail,
  findCustomerById,
  findCustomersByCompany,
  findRecentSalesByCustomer,
  insertCustomer,
  softDeleteCustomerById,
  updateCustomerById,
} from '../repositories/customer.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/pagination.js';

function roundMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

function normalizeOptional(value, maxLength) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

export function mapCustomerDto(row) {
  const dto = {
    id: Number(row.id),
    companyId: Number(row.company_id),
    name: row.name,
    contactPerson: row.contact_person || null,
    email: row.email ? String(row.email).toLowerCase() : null,
    phone: row.phone || null,
    billingAddress: row.billing_address || null,
    shippingAddress: row.shipping_address || null,
    taxNumber: row.tax_number || null,
    paymentTerms: row.payment_terms,
    creditLimit: roundMoney(row.credit_limit),
    status: row.status,
    notes: row.notes || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (row.order_count !== undefined) dto.orderCount = Number(row.order_count || 0);
  if (row.total_spent !== undefined) dto.totalSpent = roundMoney(row.total_spent);
  if (row.outstanding_balance !== undefined) {
    dto.outstandingBalance = roundMoney(row.outstanding_balance);
  }
  return dto;
}

export async function listCustomers(companyId, queryParams = {}) {
  const { page, limit, offset } = parsePaginationParams(queryParams, {
    defaultLimit: 20,
    maxLimit: 200,
  });
  const { rows, total } = await findCustomersByCompany(companyId, {
    search: queryParams.search || '',
    status: queryParams.status || 'all',
    sortBy: queryParams.sortBy || 'name',
    sortOrder: queryParams.sortOrder || 'asc',
    limit,
    offset,
  });
  return {
    customers: rows.map(mapCustomerDto),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getCustomerDetails(companyId, customerId) {
  const row = await findCustomerById(companyId, customerId);
  if (!row) throw new AppError('Customer not found.', 404);

  const recentSales = await findRecentSalesByCustomer(companyId, customerId, 20);
  return {
    customer: mapCustomerDto(row),
    orderCount: Number(row.order_count || 0),
    totalSpent: roundMoney(row.total_spent),
    outstandingBalance: roundMoney(row.outstanding_balance),
    recentSales: recentSales.map((sale) => ({
      id: Number(sale.id),
      invoiceNumber: sale.invoice_number,
      saleDate: sale.sale_date,
      grandTotal: roundMoney(sale.grand_total),
      paidAmount: roundMoney(sale.paid_amount),
      paymentStatus: sale.payment_status,
      orderStatus: sale.order_status,
    })),
  };
}

function normalizePayload(companyId, payload) {
  const email = normalizeOptional(payload.email, 255);
  return {
    companyId,
    name: String(payload.name || '').trim(),
    contactPerson: normalizeOptional(payload.contactPerson, 150),
    email: email ? email.toLowerCase() : null,
    phone: normalizeOptional(payload.phone, 50),
    billingAddress: normalizeOptional(payload.billingAddress, 1000),
    shippingAddress: normalizeOptional(payload.shippingAddress, 1000),
    taxNumber: normalizeOptional(payload.taxNumber, 100),
    paymentTerms: String(payload.paymentTerms || '').trim(),
    creditLimit: payload.creditLimit === '' || payload.creditLimit == null
      ? 0
      : roundMoney(payload.creditLimit),
    status: payload.status,
    notes: normalizeOptional(payload.notes, 2000),
  };
}

export async function createCustomer(companyId, userId, payload, auditMeta = {}) {
  const normalized = normalizePayload(companyId, payload);
  return withTransaction(async (client) => {
    if (normalized.email) {
      const conflict = await findCustomerByActiveEmail(companyId, normalized.email, {}, client);
      if (conflict) {
        throw new AppError('An active customer with this email already exists in this company.', 409);
      }
    }

    const created = await insertCustomer(client, normalized);
    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'customer.created',
      entityType: 'customer',
      entityId: created.id,
      description: `Created customer ${created.name}`,
      newValues: {
        name: created.name,
        email: created.email,
        paymentTerms: created.payment_terms,
        status: created.status,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return mapCustomerDto(created);
  });
}

export async function updateCustomer(companyId, userId, customerId, payload, auditMeta = {}) {
  const normalized = normalizePayload(companyId, payload);
  return withTransaction(async (client) => {
    const existing = await findCustomerById(companyId, customerId, client, { forUpdate: true });
    if (!existing) throw new AppError('Customer not found.', 404);

    if (normalized.email) {
      const conflict = await findCustomerByActiveEmail(
        companyId,
        normalized.email,
        { excludeId: customerId },
        client,
      );
      if (conflict) {
        throw new AppError('An active customer with this email already exists in this company.', 409);
      }
    }

    const updated = await updateCustomerById(client, companyId, customerId, normalized);
    if (!updated) throw new AppError('Customer not found.', 404);

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'customer.updated',
      entityType: 'customer',
      entityId: updated.id,
      description: `Updated customer ${updated.name}`,
      oldValues: {
        name: existing.name,
        email: existing.email,
        paymentTerms: existing.payment_terms,
        status: existing.status,
      },
      newValues: {
        name: updated.name,
        email: updated.email,
        paymentTerms: updated.payment_terms,
        status: updated.status,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return mapCustomerDto(updated);
  });
}

export async function deleteCustomer(companyId, userId, customerId, auditMeta = {}) {
  return withTransaction(async (client) => {
    const existing = await findCustomerById(companyId, customerId, client, { forUpdate: true });
    if (!existing) throw new AppError('Customer not found.', 404);

    const deleted = await softDeleteCustomerById(client, companyId, customerId);
    if (!deleted) throw new AppError('Customer not found.', 404);

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'customer.deleted',
      entityType: 'customer',
      entityId: existing.id,
      description: `Archived customer ${existing.name}`,
      oldValues: {
        name: existing.name,
        email: existing.email,
        status: existing.status,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return {
      id: Number(deleted.id),
      companyId: Number(deleted.company_id),
      name: deleted.name,
      status: deleted.status,
      deletedAt: deleted.deleted_at,
    };
  });
}
