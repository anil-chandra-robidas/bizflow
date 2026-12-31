import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

process.env.NODE_ENV = 'test';
const { errorHandler } = await import('../src/middlewares/errorHandler.js');

function formatError(error) {
  let statusCode;
  let body;
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  errorHandler(error, {}, response, () => {});
  return { statusCode, body };
}

describe('database error responses', () => {
  it('reports an unavailable database without exposing connection details', () => {
    assert.deepEqual(
      formatError({ code: 'ECONNREFUSED', message: 'connect ECONNREFUSED 10.0.0.4:5432' }),
      {
        statusCode: 503,
        body: {
          success: false,
          message: 'The database is temporarily unavailable. Please try again shortly.',
        },
      },
    );
  });

  it('identifies an incomplete schema and directs operators to migrations', () => {
    assert.deepEqual(
      formatError({ code: '42P01', message: 'relation "users" does not exist' }),
      {
        statusCode: 503,
        body: {
          success: false,
          message: 'The database schema is incomplete. Apply pending BizFlow migrations and try again.',
        },
      },
    );
  });
});
