import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseLoginResponse } from '../src/features/auth/services/loginResponse.js';

const user = { id: 12, email: 'user@example.com' };

describe('parseLoginResponse', () => {
  it('accepts the standard company-scoped session envelope', () => {
    const payload = {
      requiresCompanySelection: false,
      token: 'access-token',
      user,
      company: { id: 4 },
      membership: { id: 15 },
      permissions: ['dashboard:read'],
    };

    assert.equal(
      parseLoginResponse({ success: true, data: payload }),
      payload,
    );
  });

  it('accepts the company-selection envelope without losing its selection token', () => {
    const payload = {
      requiresCompanySelection: true,
      selectionToken: 'selection-token',
      user,
      companies: [{ companyId: 4 }, { companyId: 5 }],
    };

    assert.equal(parseLoginResponse({ success: true, data: payload }), payload);
  });

  it('surfaces an unsuccessful response message', () => {
    assert.throws(
      () => parseLoginResponse({ success: false, message: 'Invalid email or password.' }),
      { message: 'Invalid email or password.' },
    );
  });

  it('rejects missing and malformed success payloads with a clear error', () => {
    for (const response of [
      undefined,
      null,
      {},
      { success: true },
      { success: true, data: { user } },
    ]) {
      assert.throws(
        () => parseLoginResponse(response),
        /sign-in service returned (an invalid|an incomplete) response/i,
      );
    }
  });

  it('rejects incomplete company-selection and session responses', () => {
    assert.throws(
      () =>
        parseLoginResponse({
          success: true,
          data: { requiresCompanySelection: true, user, companies: [] },
        }),
      /incomplete company selection/i,
    );

    assert.throws(
      () =>
        parseLoginResponse({
          success: true,
          data: { requiresCompanySelection: false, user },
        }),
      /incomplete session/i,
    );
  });
});
