import { query } from '../config/db.js';

function normalizeIpAddress(ip) {
  if (!ip || typeof ip !== 'string') return null;
  const cleaned = ip.trim();
  if (!cleaned) return null;
  // Strip IPv6-mapped IPv4 prefix if present
  return cleaned.startsWith('::ffff:') ? cleaned.slice(7) : cleaned;
}

export async function insertActivityLog(
  client,
  {
    companyId,
    userId = null,
    action,
    entityType,
    entityId = null,
    description,
    oldValues = null,
    newValues = null,
    ipAddress = null,
    userAgent = null,
  },
) {
  const runner = client || { query };
  const normalizedIp = normalizeIpAddress(ipAddress);

  const { rows } = await runner.query(
    `INSERT INTO activity_logs (
       company_id,
       user_id,
       action,
       entity_type,
       entity_id,
       description,
       old_values,
       new_values,
       ip_address,
       user_agent
     ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::inet, $10)
     RETURNING id, created_at`,
    [
      companyId,
      userId,
      action,
      entityType,
      entityId,
      description,
      oldValues ? JSON.stringify(oldValues) : null,
      newValues ? JSON.stringify(newValues) : null,
      normalizedIp,
      userAgent || null,
    ],
  );

  return rows[0];
}
