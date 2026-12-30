import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { closePool, query } from '../src/config/db.js';

const PASSWORD = 'Settings-Test-Password-2026!';
let server;
let baseUrl;
let companyId;
let roleId;
let userId;
let token;

async function request(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json() };
}

describe('Settings company profile and security', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    const stamp = Date.now();
    const company = (await query(
      `INSERT INTO companies (name, slug, currency_code, default_tax_rate, timezone, is_active)
       VALUES ($1,$2,'USD',8.25,'UTC',TRUE) RETURNING id`,
      [`Settings Test ${stamp}`, `settings-test-${stamp}`],
    )).rows[0];
    companyId = Number(company.id);
    roleId = (await query(
      `INSERT INTO roles (company_id,name,slug,is_system)
       VALUES ($1,'Settings Admin','settings-admin',FALSE) RETURNING id`,
      [companyId],
    )).rows[0].id;
    await query(
      `INSERT INTO role_permissions (role_id,permission_id)
       SELECT $1,id FROM permissions WHERE code IN ('settings:manage')`,
      [roleId],
    );
    const passwordHash = await bcrypt.hash(PASSWORD, 6);
    userId = (await query(
      `INSERT INTO users (full_name,email,password_hash,status)
       VALUES ('Settings User',$1,$2,'active') RETURNING id`,
      [`settings-${stamp}@bizflow-test.local`, passwordHash],
    )).rows[0].id;
    await query(
      `INSERT INTO company_memberships (user_id,company_id,role_id,status)
       VALUES ($1,$2,$3,'active')`,
      [userId, companyId, roleId],
    );
    const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `settings-${stamp}@bizflow-test.local`, password: PASSWORD }),
    });
    const loginBody = await loginResponse.json();
    assert.equal(loginResponse.status, 200);
    token = loginBody.data.token;
  });

  after(async () => {
    await query('DELETE FROM activity_logs WHERE company_id=$1', [companyId]);
    await query('DELETE FROM company_memberships WHERE company_id=$1', [companyId]);
    await query('DELETE FROM roles WHERE company_id=$1', [companyId]);
    await query('DELETE FROM companies WHERE id=$1', [companyId]);
    await query('DELETE FROM users WHERE id=$1', [userId]);
    if (server) await new Promise((resolve) => server.close(resolve));
    await closePool();
  });

  it('reads and updates tenant company settings', async () => {
    const before = await request('/api/settings/company');
    assert.equal(before.status, 200);
    assert.equal(before.body.data.currencyCode, 'USD');
    const updated = await request('/api/settings/company', {
      method: 'PUT',
      body: {
        name: 'Updated Settings Company',
        legalName: 'Updated Legal Name',
        taxId: 'SETTINGS-TAX',
        email: 'settings-company@test.local',
        phone: '+1 555 0100',
        address: '1 Settings Way',
        currencyCode: 'EUR',
        defaultTaxRate: 12.5,
        timezone: 'Europe/London',
        fiscalYearStartMonth: 4,
        notificationPreferences: { lowStockAlerts: true, orderUpdates: false, paymentReceipts: true },
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.currencyCode, 'EUR');
    assert.equal(updated.body.data.defaultTaxRate, 12.5);
  });

  it('updates profile and rejects wrong current password', async () => {
    const profile = await request('/api/settings/profile', {
      method: 'PUT',
      body: { fullName: 'Updated Settings User', phone: '+1 555 0101', avatarUrl: null },
    });
    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.fullName, 'Updated Settings User');
    const wrong = await request('/api/settings/security/password', {
      method: 'POST',
      body: { currentPassword: 'WrongPassword!', newPassword: 'A-New-Secure-Password-2026!' },
    });
    assert.equal(wrong.status, 400);
  });
});
