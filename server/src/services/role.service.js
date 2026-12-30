import { withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import {
  countRoleMemberships,
  deleteRole,
  findPermissionCatalog,
  findPermissionsByCodes,
  findRoleById,
  findRoleNameConflict,
  findRolePermissions,
  findRolePermissionCodes,
  findRolesByCompany,
  insertRole,
  replaceRolePermissions,
  updateRole,
} from '../repositories/role.repository.js';
import {
  countActivePermissionHolders,
  findCurrentActorPermissions,
  lockCompanyForAdminMutation,
} from '../repositories/user.repository.js';
import { AppError } from '../utils/AppError.js';

const ADMIN_PERMISSIONS = ['users:manage', 'roles:manage'];

function normalizeRoleName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function slugifyRoleName(value) {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

function mapRole(row, permissions = null) {
  return {
    id: Number(row.id),
    companyId: Number(row.company_id),
    name: row.name,
    slug: row.slug,
    description: row.description || null,
    isSystem: row.is_system,
    memberCount: row.member_count === undefined ? undefined : Number(row.member_count),
    permissionCount: row.permission_count === undefined ? undefined : Number(row.permission_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(permissions ? { permissions } : {}),
  };
}

async function ensureCompanyLock(client, companyId) {
  const company = await lockCompanyForAdminMutation(client, companyId);
  if (!company) throw new AppError('Company not found.', 404);
}

async function assertLiveRoleManager(client, companyId, actorMembershipId, actorId) {
  const permissions = await findCurrentActorPermissions(
    client,
    companyId,
    actorMembershipId,
    actorId,
  );
  if (!permissions.includes('roles:manage')) {
    throw new AppError('Your active company permissions no longer allow this operation.', 403);
  }
  return new Set(permissions);
}

async function validatePermissions(client, codes, actorPermissions) {
  const uniqueCodes = [...new Set(codes)];
  if (uniqueCodes.length !== codes.length) {
    throw new AppError('Permission list must not contain duplicates.', 400);
  }
  const catalogCodes = await findPermissionsByCodes(client, uniqueCodes);
  if (catalogCodes.length !== uniqueCodes.length) {
    throw new AppError('Permission list contains an unknown permission.', 400);
  }
  const actorSet = actorPermissions instanceof Set
    ? actorPermissions
    : new Set(actorPermissions || []);
  if (uniqueCodes.some((code) => !actorSet.has(code))) {
    throw new AppError('You cannot grant permissions you do not hold.', 403);
  }
  return uniqueCodes;
}

async function assertManagersNotRemoved(client, companyId, beforeCounts) {
  const afterCounts = await countActivePermissionHolders(client, companyId);
  const lockedOut = ADMIN_PERMISSIONS.some((permission) =>
    (beforeCounts.get(permission) || 0) > 0 && (afterCounts.get(permission) || 0) === 0);
  if (lockedOut) {
    throw new AppError(
      'This permission change would leave the company without an active member who can manage users and roles.',
      409,
    );
  }
}

async function getRoleDetails(companyId, roleId, client = null) {
  const role = await findRoleById(companyId, roleId, client);
  if (!role) throw new AppError('Role not found in this company.', 404);
  const [permissions, memberCount] = await Promise.all([
    findRolePermissions(companyId, roleId, client),
    countRoleMemberships(client, companyId, roleId),
  ]);
  return {
    ...mapRole(role, permissions),
    memberCount,
    permissionCount: permissions.length,
  };
}

function translateDuplicateRoleError(error) {
  if (error?.code === '23505') {
    return new AppError('A role with that name already exists in this company.', 409);
  }
  return error;
}

export async function listCompanyRoles(companyId) {
  const roles = await findRolesByCompany(companyId);
  return roles.map((role) => mapRole(role));
}

export async function getCompanyRole(companyId, roleId) {
  return getRoleDetails(companyId, roleId);
}

export async function listPermissions() {
  return findPermissionCatalog();
}

export async function createCompanyRole(
  companyId,
  actorId,
  actorMembershipId,
  payload,
  auditMeta = {},
) {
  try {
    return await withTransaction(async (client) => {
      await ensureCompanyLock(client, companyId);
      const livePermissions = await assertLiveRoleManager(
        client,
        companyId,
        actorMembershipId,
        actorId,
      );
      const name = normalizeRoleName(payload.name);
      const slug = slugifyRoleName(name);
      if (!slug) throw new AppError('Role name must include at least one letter or number.', 400);
      if (await findRoleNameConflict(client, companyId, name, slug)) {
        throw new AppError('A role with that name already exists in this company.', 409);
      }

      const permissionCodes = await validatePermissions(
        client,
        payload.permissionCodes || [],
        livePermissions,
      );
      const role = await insertRole(client, {
        companyId,
        name,
        slug,
        description: payload.description?.trim() || null,
      });
      await replaceRolePermissions(client, companyId, role.id, permissionCodes);
      await insertActivityLog(client, {
        companyId,
        userId: actorId,
        action: 'role.created',
        entityType: 'role',
        entityId: role.id,
        description: `Created custom role ${role.name}`,
        newValues: { name: role.name, permissionCodes },
        ipAddress: auditMeta.ipAddress,
        userAgent: auditMeta.userAgent,
      });
      return getRoleDetails(companyId, role.id, client);
    });
  } catch (error) {
    throw translateDuplicateRoleError(error);
  }
}

export async function updateCompanyRole(
  companyId,
  actorId,
  actorMembershipId,
  roleId,
  payload,
  auditMeta = {},
) {
  try {
    return await withTransaction(async (client) => {
      await ensureCompanyLock(client, companyId);
      const livePermissions = await assertLiveRoleManager(
        client,
        companyId,
        actorMembershipId,
        actorId,
      );
      const role = await findRoleById(companyId, roleId, client, { forUpdate: true });
      if (!role) throw new AppError('Role not found in this company.', 404);
      if (role.is_system) throw new AppError('System roles cannot be edited.', 409);

      const changesPermissions = Object.hasOwn(payload, 'permissionCodes');
      const beforeCounts = changesPermissions
        ? await countActivePermissionHolders(client, companyId)
        : null;
      const previousCodes = changesPermissions
        ? await findRolePermissionCodes(client, companyId, roleId)
        : null;
      const nextCodes = changesPermissions
        ? await validatePermissions(client, payload.permissionCodes, livePermissions)
        : null;
      const name = payload.name === undefined ? role.name : normalizeRoleName(payload.name);
      const slug = payload.name === undefined ? role.slug : slugifyRoleName(name);
      if (!slug) throw new AppError('Role name must include at least one letter or number.', 400);
      const description = payload.description === undefined
        ? role.description
        : (payload.description?.trim() || null);
      if (await findRoleNameConflict(client, companyId, name, slug, roleId)) {
        throw new AppError('A role with that name already exists in this company.', 409);
      }

      const updated = await updateRole(client, companyId, roleId, { name, slug, description });
      if (!updated) throw new AppError('Role not found in this company.', 404);
      if (changesPermissions) {
        await replaceRolePermissions(client, companyId, roleId, nextCodes);
        await assertManagersNotRemoved(client, companyId, beforeCounts);
      }
      await insertActivityLog(client, {
        companyId,
        userId: actorId,
        action: changesPermissions ? 'role.permissions_changed' : 'role.updated',
        entityType: 'role',
        entityId: roleId,
        description: changesPermissions
          ? `Changed permissions for custom role ${updated.name}`
          : `Updated custom role ${updated.name}`,
        oldValues: {
          name: role.name,
          description: role.description,
          ...(previousCodes ? { permissionCodes: previousCodes } : {}),
        },
        newValues: {
          name: updated.name,
          description: updated.description,
          ...(nextCodes ? { permissionCodes: nextCodes } : {}),
        },
        ipAddress: auditMeta.ipAddress,
        userAgent: auditMeta.userAgent,
      });
      return getRoleDetails(companyId, roleId, client);
    });
  } catch (error) {
    throw translateDuplicateRoleError(error);
  }
}

export async function replaceCompanyRolePermissions(
  companyId,
  actorId,
  actorMembershipId,
  roleId,
  codes,
  auditMeta = {},
) {
  return withTransaction(async (client) => {
    await ensureCompanyLock(client, companyId);
    const livePermissions = await assertLiveRoleManager(
      client,
      companyId,
      actorMembershipId,
      actorId,
    );
    const beforeCounts = await countActivePermissionHolders(client, companyId);
    const role = await findRoleById(companyId, roleId, client, { forUpdate: true });
    if (!role) throw new AppError('Role not found in this company.', 404);
    if (role.is_system) throw new AppError('System role permissions cannot be edited.', 409);

    const nextCodes = await validatePermissions(client, codes, livePermissions);
    const previousCodes = await findRolePermissionCodes(client, companyId, roleId);
    await replaceRolePermissions(client, companyId, roleId, nextCodes);
    await assertManagersNotRemoved(client, companyId, beforeCounts);

    await insertActivityLog(client, {
      companyId,
      userId: actorId,
      action: 'role.permissions_changed',
      entityType: 'role',
      entityId: roleId,
      description: `Changed permissions for custom role ${role.name}`,
      oldValues: { permissionCodes: previousCodes },
      newValues: { permissionCodes: nextCodes },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return getRoleDetails(companyId, roleId, client);
  });
}

export async function deleteCompanyRole(
  companyId,
  actorId,
  actorMembershipId,
  roleId,
  auditMeta = {},
) {
  return withTransaction(async (client) => {
    await ensureCompanyLock(client, companyId);
    await assertLiveRoleManager(client, companyId, actorMembershipId, actorId);
    const role = await findRoleById(companyId, roleId, client, { forUpdate: true });
    if (!role) throw new AppError('Role not found in this company.', 404);
    if (role.is_system) throw new AppError('System roles cannot be deleted.', 409);
    if (await countRoleMemberships(client, companyId, roleId)) {
      throw new AppError('Role is assigned to company members and cannot be deleted.', 409);
    }

    const deleted = await deleteRole(client, companyId, roleId);
    if (!deleted) throw new AppError('Role not found in this company.', 404);
    await insertActivityLog(client, {
      companyId,
      userId: actorId,
      action: 'role.deleted',
      entityType: 'role',
      entityId: roleId,
      description: `Deleted custom role ${role.name}`,
      oldValues: { name: role.name, slug: role.slug },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return { id: Number(deleted.id), deleted: true };
  });
}
