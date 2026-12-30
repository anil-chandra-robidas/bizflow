import { withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import {
  countActiveProductsInCategory,
  findCategoriesByCompany,
  findCategoryById,
  findCategoryConflict,
  insertCategory,
  softDeleteCategoryById,
  updateCategoryById,
} from '../repositories/category.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/pagination.js';

function mapCategoryDto(row) {
  return {
    id: Number(row.id),
    companyId: Number(row.company_id),
    name: row.name,
    code: row.code,
    description: row.description || '',
    status: row.status,
    productCount: Number(row.product_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function assertNoConflict(conflict, { name, code }) {
  if (!conflict) return;
  if (String(conflict.name).toLowerCase() === name.toLowerCase()) {
    throw new AppError(`Category name "${name}" already exists in this company.`, 409);
  }
  if (String(conflict.code).toUpperCase() === code.toUpperCase()) {
    throw new AppError(`Category code "${code}" already exists in this company.`, 409);
  }
}

export async function listCategories(companyId, queryParams = {}) {
  const { page, limit, offset } = parsePaginationParams(queryParams, {
    defaultLimit: 20,
    maxLimit: 200,
  });

  const { rows, total } = await findCategoriesByCompany(companyId, {
    search: queryParams.search || '',
    status: queryParams.status || 'all',
    sortBy: queryParams.sortBy || 'name',
    sortOrder: queryParams.sortOrder || 'asc',
    limit,
    offset,
  });

  return {
    categories: rows.map(mapCategoryDto),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getCategoryDetails(companyId, categoryId) {
  const row = await findCategoryById(companyId, categoryId);
  if (!row) {
    throw new AppError('Category not found.', 404);
  }
  return mapCategoryDto(row);
}

export async function createCategory(companyId, userId, payload, auditMeta = {}) {
  const name = String(payload.name || '').trim();
  const code = String(payload.code || '').trim().toUpperCase();
  const description = payload.description ? String(payload.description).trim() : null;
  const status = payload.status || 'active';

  return withTransaction(async (client) => {
    const conflict = await findCategoryConflict(companyId, { name, code }, client);
    assertNoConflict(conflict, { name, code });

    const created = await insertCategory(client, {
      companyId,
      name,
      code,
      description,
      status,
    });

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'category.created',
      entityType: 'category',
      entityId: created.id,
      description: `Created category ${created.name} (${created.code})`,
      newValues: { name: created.name, code: created.code, status: created.status },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return mapCategoryDto({ ...created, product_count: 0 });
  });
}

export async function updateCategory(companyId, userId, categoryId, payload, auditMeta = {}) {
  const name = String(payload.name || '').trim();
  const code = String(payload.code || '').trim().toUpperCase();
  const description = payload.description ? String(payload.description).trim() : null;

  return withTransaction(async (client) => {
    const existing = await findCategoryById(companyId, categoryId, client, { forUpdate: true });
    if (!existing) {
      throw new AppError('Category not found.', 404);
    }

    const conflict = await findCategoryConflict(
      companyId,
      { name, code, excludeId: categoryId },
      client,
    );
    assertNoConflict(conflict, { name, code });

    const nextStatus = payload.status || existing.status;
    const updated = await updateCategoryById(client, companyId, categoryId, {
      name,
      code,
      description,
      status: nextStatus,
    });

    const productCount = await countActiveProductsInCategory(client, companyId, categoryId);

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'category.updated',
      entityType: 'category',
      entityId: updated.id,
      description: `Updated category ${updated.name} (${updated.code})`,
      oldValues: {
        name: existing.name,
        code: existing.code,
        status: existing.status,
      },
      newValues: {
        name: updated.name,
        code: updated.code,
        status: updated.status,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return mapCategoryDto({ ...updated, product_count: productCount });
  });
}

export async function deleteCategory(companyId, userId, categoryId, auditMeta = {}) {
  return withTransaction(async (client) => {
    const existing = await findCategoryById(companyId, categoryId, client, { forUpdate: true });
    if (!existing) {
      throw new AppError('Category not found.', 404);
    }

    const referencingCount = await countActiveProductsInCategory(client, companyId, categoryId);
    if (referencingCount > 0) {
      throw new AppError(
        `Cannot delete category "${existing.name}" because ${referencingCount} active product(s) still reference it.`,
        409,
      );
    }

    const deleted = await softDeleteCategoryById(client, companyId, categoryId);

    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'category.deleted',
      entityType: 'category',
      entityId: existing.id,
      description: `Archived category ${existing.name} (${existing.code})`,
      oldValues: { name: existing.name, code: existing.code, status: existing.status },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return {
      id: Number(deleted.id),
      name: deleted.name,
      code: deleted.code,
      deletedAt: deleted.deleted_at,
    };
  });
}
