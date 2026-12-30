import bcrypt from 'bcryptjs';
import { closePool, pool } from '../config/db.js';

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required.`);
  }
  return value;
}

async function bootstrapAdmin() {
  const email = requireEnv('BOOTSTRAP_ADMIN_EMAIL').toLowerCase();
  const password = requireEnv('BOOTSTRAP_ADMIN_PASSWORD');
  const fullName = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'BizFlow Owner';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL must be a valid email address.');
  }
  if (email === 'demo@bizflow-demo.local') {
    throw new Error('The public demo account cannot be used as the owner account.');
  }
  if (password.length < 12) {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD must contain at least 12 characters.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const userResult = await client.query(
      `INSERT INTO users (full_name, email, password_hash, status, two_factor_enabled)
       VALUES ($1, $2, $3, 'active', FALSE)
       ON CONFLICT (LOWER(email)) WHERE deleted_at IS NULL
       DO UPDATE SET full_name = EXCLUDED.full_name,
                     password_hash = EXCLUDED.password_hash,
                     status = 'active',
                     token_version = users.token_version + 1
       RETURNING id`,
      [fullName, email, passwordHash],
    );

    const membershipResult = await client.query(
      `INSERT INTO company_memberships (user_id, company_id, role_id, status)
       SELECT $1, c.id, r.id, 'active'
       FROM companies c
       JOIN roles r ON r.company_id = c.id AND r.slug = 'super_admin'
       WHERE c.slug = 'bizflow-enterprise' AND c.deleted_at IS NULL
       ON CONFLICT (user_id, company_id)
       DO UPDATE SET role_id = EXCLUDED.role_id, status = 'active'
       RETURNING id`,
      [userResult.rows[0].id],
    );

    if (membershipResult.rowCount !== 1) {
      throw new Error('BizFlow Enterprise Super Admin role is missing; seed the database first.');
    }

    await client.query('COMMIT');
    console.log('Private owner account provisioned.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await closePool();
  }
}

bootstrapAdmin().catch((error) => {
  console.error(`Owner account provisioning failed: ${error.message}`);
  process.exitCode = 1;
});
