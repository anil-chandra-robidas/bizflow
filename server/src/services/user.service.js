import { withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import {
  countActivePermissionHolders,
  deleteMembership,
  findMembershipActivity,
  findMembershipById,
  findMembershipRolePermissionCodes,
  findMembershipsByCompany,
  findCurrentActorPermissions,
  lockCompanyForAdminMutation,
  updateMembershipRole,
  updateMembershipStatus,
} from '../repositories/user.repository.js';
import {
  findRoleById,
  findRolePermissionCodes,
  findRolePermissions,
} from '../repositories/role.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/pagination.js';

const ADMIN_PERMISSIONS = ['users:manage', 'roles:manage'];

function mapMembership(row) {
  return {
    id: Number(row.membership_id),
    userId: Number(row.user_id),
    companyId: Number(row.company_id),
    roleId: Number(row.role_id),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || null,
    avatarUrl: row.avatar_url || null,
    status: row.membership_status,
    joinedAt: row.joined_at,
    updatedAt: row.membership_updated_at,
    role: {
      id: Number(row.role_id),
      name: row.role_name,
      slug: row.role_slug,
      isSystem: row.role_is_system,
    },
  };
}

async function assertAdministratorsNotLockedOut(client, companyId, beforeCounts) {
  const afterCounts = await countActivePermissionHolders(client, companyId);
  const missing = ADMIN_PERMISSIONS.filter((permission) =>
    (beforeCounts.get(permission) || 0) > 0 && (afterCounts.get(permission) || 0) < 1);
  if (missing.length) {
    throw new AppError(
      'This change would leave the company without an active member who can manage users and roles.',
      409,
    );
  }
}

function assertActorCanGrant(actorPermissions, rolePermissions) {
  const allowed = actorPermissions instanceof Set ? actorPermissions : new Set(actorPermissions || []);
  const excess = rolePermissions.filter((permission) => !allowed.has(permission));
  if (excess.length) {
    throw new AppError('You cannot assign a role with permissions you do not hold.', 403);
  }
}

async function assertLiveActorPermission(client, companyId, actorMembershipId, actorId, permission) {
  const permissions = await findCurrentActorPermissions(
    client,
    companyId,
    actorMembershipId,
    actorId,
  );
  if (!permissions.includes(permission)) {
    throw new AppError('Your active company permissions no longer allow this operation.', 403);
  }
  return new Set(permissions);
}

async function ensureCompanyLock(client, companyId) {
  const company = await lockCompanyForAdminMutation(client, companyId);
  if (!company) throw new AppError('Company not found.', 404);
}

export async function listCompanyUsers(companyId, queryParams = {}) {
  const { page, limit, offset } = parsePaginationParams(queryParams, {
    defaultLimit: 20,
    maxLimit: 200,
  });
  const { rows, total } = await findMembershipsByCompany(companyId, {
    search: queryParams.search || '',
    status: queryParams.status || 'all',
    roleId: queryParams.roleId || null,
    sortBy: queryParams.sortBy || 'name',
    sortOrder: queryParams.sortOrder || 'asc',
    limit,
    offset,
  });

  return {
    memberships: rows.map(mapMembership),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getCompanyUser(companyId, membershipId, client = null) {
  const membership = await findMembershipById(companyId, membershipId, client);
  if (!membership) throw new AppError('Company membership not found.', 404);
  const [permissions, activity] = await Promise.all([
    findRolePermissions(companyId, membership.role_id, client),
    findMembershipActivity(companyId, membershipId, client),
  ]);
  return {
    ...mapMembership(membership),
    permissions,
    activity: activity.map((entry) => ({
      id: Number(entry.id),
      action: entry.action,
      description: entry.description,
      actorName: entry.actor_name || null,
      createdAt: entry.created_at,
    })),
  };
}

export async function assignCompanyRole(
  companyId,
  actorId,
  actorMembershipId,
  membershipId,
  roleId,
  auditMeta = {},
) {
  if (Number(membershipId) === Number(actorMembershipId)) {
    throw new AppError('Use another active company administrator to change your own role.', 409);
  }

  return withTransaction(async (client) => {
    await ensureCompanyLock(client, companyId);
    const livePermissions = await assertLiveActorPermission(
      client,
      companyId,
      actorMembershipId,
      actorId,
      'users:manage',
    );
    const beforeCounts = await countActivePermissionHolders(client, companyId);
    const membership = await findMembershipById(companyId, membershipId, client, { forUpdate: true });
    if (!membership) throw new AppError('Company membership not found.', 404);
    if (membership.membership_status === 'invited') {
      throw new AppError('Invited memberships cannot be changed without invitation acceptance.', 409);
    }
    const role = await findRoleById(companyId, roleId, client);
    if (!role) throw new AppError('Role not found in this company.', 404);
    if (Number(membership.role_id) === Number(roleId)) {
      throw new AppError('Membership already has this role.', 409);
    }

    const targetPermissions = await findRolePermissionCodes(client, companyId, roleId);
    assertActorCanGrant(livePermissions, targetPermissions);

    const updated = await updateMembershipRole(client, companyId, membershipId, roleId);
    await assertAdministratorsNotLockedOut(client, companyId, beforeCounts);
    await insertActivityLog(client, {
      companyId,
      userId: actorId,
      action: 'user.role_changed',
      entityType: 'company_membership',
      entityId: membershipId,
      description: `Changed ${membership.full_name}'s company role to ${role.name}`,
      oldValues: { roleId: Number(membership.role_id), roleName: membership.role_name },
      newValues: { roleId: Number(updated.role_id), roleName: role.name },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return getCompanyUser(companyId, membershipId, client);
  });
}

export async function changeCompanyMembershipStatus(
  companyId,
  actorId,
  actorMembershipId,
  membershipId,
  status,
  auditMeta = {},
) {
  if (Number(membershipId) === Number(actorMembershipId)) {
    throw new AppError('You cannot suspend or reactivate your current company membership.', 409);
  }

  return withTransaction(async (client) => {
    await ensureCompanyLock(client, companyId);
    const livePermissions = await assertLiveActorPermission(
      client,
      companyId,
      actorMembershipId,
      actorId,
      'users:manage',
    );
    const beforeCounts = await countActivePermissionHolders(client, companyId);
    const membership = await findMembershipById(companyId, membershipId, client, { forUpdate: true });
    if (!membership) throw new AppError('Company membership not found.', 404);
    if (membership.membership_status === status) {
      throw new AppError(`Membership is already ${status}.`, 409);
    }
    if (membership.membership_status === 'invited') {
      throw new AppError('Invited memberships cannot be activated without invitation acceptance.', 409);
    }
    if (
      (status === 'active' && membership.membership_status !== 'suspended')
      || (status === 'suspended' && membership.membership_status !== 'active')
    ) {
      throw new AppError('Only suspended memberships can be reactivated and active memberships can be suspended.', 409);
    }

    if (status === 'active') {
      const permissions = await findMembershipRolePermissionCodes(client, companyId, membershipId);
      assertActorCanGrant(livePermissions, permissions);
    }

    const updated = await updateMembershipStatus(client, companyId, membershipId, status);
    await assertAdministratorsNotLockedOut(client, companyId, beforeCounts);
    await insertActivityLog(client, {
      companyId,
      userId: actorId,
      action: 'user.membership_status_changed',
      entityType: 'company_membership',
      entityId: membershipId,
      description: `Changed ${membership.full_name}'s membership status to ${status}`,
      oldValues: { status: membership.membership_status },
      newValues: { status: updated.status },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return getCompanyUser(companyId, membershipId, client);
  });
}

export async function removeCompanyMembership(
  companyId,
  actorId,
  actorMembershipId,
  membershipId,
  auditMeta = {},
) {
  if (Number(membershipId) === Number(actorMembershipId)) {
    throw new AppError('You cannot remove your current company membership.', 409);
  }

  return withTransaction(async (client) => {
    await ensureCompanyLock(client, companyId);
    await assertLiveActorPermission(
      client,
      companyId,
      actorMembershipId,
      actorId,
      'users:manage',
    );
    const beforeCounts = await countActivePermissionHolders(client, companyId);
    const membership = await findMembershipById(companyId, membershipId, client, { forUpdate: true });
    if (!membership) throw new AppError('Company membership not found.', 404);

    const removed = await deleteMembership(client, companyId, membershipId);
    await assertAdministratorsNotLockedOut(client, companyId, beforeCounts);
    await insertActivityLog(client, {
      companyId,
      userId: actorId,
      action: 'user.membership_removed',
      entityType: 'company_membership',
      entityId: membershipId,
      description: `Removed ${membership.full_name} from the company`,
      oldValues: {
        userId: Number(removed.user_id),
        status: removed.status,
        roleId: Number(removed.role_id),
        roleName: membership.role_name,
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });

    return { id: Number(removed.id), removed: true };
  });
}
