import bcrypt from 'bcryptjs';
import { withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import {
  findCompanySettings,
  findPasswordHash,
  findUserProfile,
  updateCompanySettings,
  updatePasswordHash,
  updateUserProfile,
} from '../repositories/settings.repository.js';
import { AppError } from '../utils/AppError.js';

function mapCompany(row) {
  return {
    id: Number(row.id),
    name: row.name,
    slug: row.slug,
    legalName: row.legal_name || null,
    taxId: row.tax_id || null,
    email: row.email || null,
    phone: row.phone || null,
    address: row.address || null,
    logoUrl: row.logo_url || null,
    currencyCode: row.currency_code,
    defaultTaxRate: Number(row.default_tax_rate),
    timezone: row.timezone,
    fiscalYearStartMonth: Number(row.fiscal_year_start_month),
    notificationPreferences: row.notification_preferences || {
      lowStockAlerts: true,
      orderUpdates: true,
      paymentReceipts: true,
    },
    subscriptionPlan: row.subscription_plan,
    subscriptionStatus: row.subscription_status,
  };
}

function mapProfile(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || null,
    avatarUrl: row.avatar_url || null,
    twoFactorEnabled: Boolean(row.two_factor_enabled),
  };
}

export async function getCompanySettings(companyId) {
  const row = await findCompanySettings(companyId);
  if (!row) throw new AppError('Company not found.', 404);
  return mapCompany(row);
}

export async function updateCompany(companyId, userId, payload, auditMeta = {}) {
  return withTransaction(async (client) => {
    await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId]);
    const previous = await findCompanySettings(companyId, client);
    if (!previous) throw new AppError('Company not found.', 404);
    const row = await updateCompanySettings(companyId, payload, client);
    await insertActivityLog(client, {
      companyId,
      userId,
      action: 'settings.company_updated',
      entityType: 'company',
      entityId: companyId,
      description: 'Updated company profile and business preferences',
      oldValues: mapCompany(previous),
      newValues: mapCompany(row),
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
    });
    return mapCompany(row);
  });
}

export async function getProfile(userId) {
  const row = await findUserProfile(userId);
  if (!row) throw new AppError('Profile not found.', 404);
  return mapProfile(row);
}

export async function updateProfile(userId, payload, auditMeta = {}) {
  const row = await updateUserProfile(userId, payload);
  if (!row) throw new AppError('Profile not found.', 404);
  return mapProfile(row);
}

export async function changePassword(userId, payload) {
  const passwordHash = await findPasswordHash(userId);
  if (!passwordHash) throw new AppError('Profile not found.', 404);
  if (!(await bcrypt.compare(payload.currentPassword, passwordHash))) {
    throw new AppError('Current password is incorrect.', 400);
  }
  const nextHash = await bcrypt.hash(payload.newPassword, 12);
  if (!(await updatePasswordHash(userId, nextHash))) {
    throw new AppError('Profile not found.', 404);
  }
  return { passwordChanged: true };
}
