import { query } from '../config/db.js';

export async function findCompanySettings(companyId, client = null) {
  const executor = client?.query ? client : { query };
  const { rows } = await executor.query(
    `SELECT id, name, slug, legal_name, tax_id, email, phone, address, logo_url,
            currency_code, default_tax_rate, timezone, fiscal_year_start_month,
            notification_preferences, subscription_plan, subscription_status
     FROM companies
     WHERE id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [companyId],
  );
  return rows[0] || null;
}

export async function updateCompanySettings(companyId, values, client = null) {
  const executor = client?.query ? client : { query };
  const { rows } = await executor.query(
    `UPDATE companies
     SET name = $2,
         legal_name = $3,
         tax_id = $4,
         email = $5,
         phone = $6,
         address = $7,
         currency_code = $8,
         default_tax_rate = $9,
         timezone = $10,
         fiscal_year_start_month = $11,
         notification_preferences = $12::jsonb,
         updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id, name, slug, legal_name, tax_id, email, phone, address, logo_url,
               currency_code, default_tax_rate, timezone, fiscal_year_start_month,
               notification_preferences, subscription_plan, subscription_status`,
    [
      companyId,
      values.name,
      values.legalName,
      values.taxId,
      values.email,
      values.phone,
      values.address,
      values.currencyCode,
      values.defaultTaxRate,
      values.timezone,
      values.fiscalYearStartMonth,
      JSON.stringify(values.notificationPreferences),
    ],
  );
  return rows[0] || null;
}

export async function findUserProfile(userId) {
  const { rows } = await query(
    `SELECT id, full_name, email, phone, avatar_url, two_factor_enabled
     FROM users
     WHERE id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [userId],
  );
  return rows[0] || null;
}

export async function updateUserProfile(userId, values) {
  const { rows } = await query(
    `UPDATE users
     SET full_name = $2,
         phone = $3,
         avatar_url = $4,
         updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id, full_name, email, phone, avatar_url, two_factor_enabled`,
    [userId, values.fullName, values.phone, values.avatarUrl],
  );
  return rows[0] || null;
}

export async function findPasswordHash(userId) {
  const { rows } = await query(
    `SELECT password_hash
     FROM users
     WHERE id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [userId],
  );
  return rows[0]?.password_hash || null;
}

export async function updatePasswordHash(userId, passwordHash) {
  const { rows } = await query(
    `UPDATE users
     SET password_hash = $2,
         token_version = token_version + 1,
         updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id`,
    [userId, passwordHash],
  );
  return rows[0] || null;
}
