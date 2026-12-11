import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import validate from '../../src/middleware/validate.js';
import ApiError from '../../src/utils/ApiError.js';

describe('validate middleware', () => {
  it('validates body, query, and params and stores parsed values on req.validated', () => {
    const middleware = validate({
      params: z.object({ id: z.string().min(3) }),
      query: z.object({ page: z.coerce.number().int().min(1).default(1) }),
      body: z.object({ amountMinor: z.number().int().positive() }),
    });

    const originalQuery = { page: '2' };
    const req = {
      params: { id: 'req_123' },
      query: originalQuery,
      body: { amountMinor: 1500, extraIgnored: true },
    };

    let nextArg = Symbol('unset');
    middleware(req, {}, (err) => {
      nextArg = err;
    });

    assert.equal(nextArg, undefined);
    assert.deepEqual(req.params, { id: 'req_123' });
    assert.deepEqual(req.body, { amountMinor: 1500 });
    assert.deepEqual(req.validated, {
      params: { id: 'req_123' },
      query: { page: 2 },
      body: { amountMinor: 1500 },
    });
    assert.equal(req.query, originalQuery);
  });

  it('forwards ApiError(400) with field details when validation fails', () => {
    const middleware = validate({
      body: z.object({
        currency: z.literal('ETB'),
        amountMinor: z.number().int().positive(),
      }),
    });

    const req = {
      body: { currency: 'USD', amountMinor: -10 },
    };

    let nextArg;
    middleware(req, {}, (err) => {
      nextArg = err;
    });

    assert.ok(nextArg instanceof ApiError);
    assert.equal(nextArg.statusCode, 400);
    assert.equal(nextArg.message, 'Validation failed');
    assert.equal(nextArg.details.length, 2);
    assert.equal(nextArg.details[0].location, 'body');
  });

  it('treats undefined body as empty object while rejecting explicit null', () => {
    const middleware = validate({
      body: z.object({ name: z.string() }),
    });

    let errForUndefined;
    middleware({ body: undefined }, {}, (err) => {
      errForUndefined = err;
    });
    assert.ok(errForUndefined instanceof ApiError);
    assert.equal(errForUndefined.details[0].path, 'name');

    let errForNull;
    middleware({ body: null }, {}, (err) => {
      errForNull = err;
    });
    assert.ok(errForNull instanceof ApiError);
    assert.equal(errForNull.statusCode, 400);
  });
});
