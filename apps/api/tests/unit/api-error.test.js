import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ApiError from '../../src/utils/ApiError.js';

describe('ApiError', () => {
  it('sets Error inheritance, statusCode, message, details, and operational flag', () => {
    const details = [{ path: 'amount', message: 'Must be positive' }];
    const error = new ApiError(400, 'Invalid payload', details, true);

    assert.ok(error instanceof Error);
    assert.ok(error instanceof ApiError);
    assert.equal(error.name, 'ApiError');
    assert.equal(error.statusCode, 400);
    assert.equal(error.message, 'Invalid payload');
    assert.deepEqual(error.details, details);
    assert.equal(error.isOperational, true);
    assert.ok(typeof error.stack === 'string' && error.stack.length > 0);
  });

  it('provides helper factory methods with expected HTTP status codes', () => {
    assert.equal(ApiError.badRequest('bad').statusCode, 400);
    assert.equal(ApiError.unauthorized().statusCode, 401);
    assert.equal(ApiError.forbidden().statusCode, 403);
    assert.equal(ApiError.notFound().statusCode, 404);
    assert.equal(ApiError.conflict().statusCode, 409);
    assert.equal(ApiError.tooManyRequests().statusCode, 429);

    const internal = ApiError.internal();
    assert.equal(internal.statusCode, 500);
    assert.equal(internal.isOperational, false);
  });
});
