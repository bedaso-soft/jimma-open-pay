import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import ApiError from '../../src/utils/ApiError.js';
import { createErrorHandler } from '../../src/middleware/error-handler.js';

const noopLogger = {
  error: () => {},
  warn: () => {},
  info: () => {},
  debug: () => {},
};

const invokeErrorHandler = (err, options = {}) => {
  const handler = createErrorHandler({
    logger: options.logger ?? noopLogger,
  });

  const req = {
    id: 'test-req-id-1234',
    method: 'POST',
    originalUrl: '/api/test',
  };

  let statusCode;
  let jsonBody;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      jsonBody = body;
      return this;
    },
  };

  handler(err, req, res, () => {});
  return { statusCode, jsonBody };
};

describe('errorHandler middleware', () => {
  it('formats operational ApiError with requestId and details', () => {
    const { statusCode, jsonBody } = invokeErrorHandler(
      new ApiError(422, 'Unprocessable entity', [{ path: 'field', message: 'bad' }])
    );

    assert.equal(statusCode, 422);
    assert.deepEqual(jsonBody, {
      success: false,
      message: 'Unprocessable entity',
      requestId: 'test-req-id-1234',
      details: [{ path: 'field', message: 'bad' }],
    });
  });

  it('handles malformed JSON SyntaxError as 400', () => {
    const syntaxErr = new SyntaxError('Unexpected token');
    syntaxErr.status = 400;
    syntaxErr.body = '{bad';

    const { statusCode, jsonBody } = invokeErrorHandler(syntaxErr);
    assert.equal(statusCode, 400);
    assert.equal(jsonBody.message, 'Invalid JSON request body');
  });

  it('handles ZodError as 400 Validation failed', () => {
    const result = z.object({ amount: z.number() }).safeParse({ amount: 'bad' });
    const { statusCode, jsonBody } = invokeErrorHandler(result.error);

    assert.equal(statusCode, 400);
    assert.equal(jsonBody.message, 'Validation failed');
    assert.equal(jsonBody.details[0].path, 'amount');
  });

  it('handles Mongoose ValidationError, CastError, and MongoDB 11000 duplicate key', () => {
    const validationErr = {
      name: 'ValidationError',
      errors: { email: { path: 'email', message: 'Email is invalid' } },
    };
    const vRes = invokeErrorHandler(validationErr);
    assert.equal(vRes.statusCode, 400);
    assert.equal(vRes.jsonBody.details[0].path, 'email');

    const castErr = { name: 'CastError', path: '_id', value: 'not-an-id' };
    const cRes = invokeErrorHandler(castErr);
    assert.equal(cRes.statusCode, 400);
    assert.equal(cRes.jsonBody.message, 'Invalid resource identifier');

    const dupErr = { code: 11000, keyPattern: { email: 1 } };
    const dRes = invokeErrorHandler(dupErr);
    assert.equal(dRes.statusCode, 409);
    assert.equal(dRes.jsonBody.message, 'Resource already exists');
    assert.deepEqual(dRes.jsonBody.details, { fields: ['email'] });
  });

  it('masks unexpected internal errors and logs them without exposing internals in response', () => {
    const logged = [];
    const mockLogger = {
      ...noopLogger,
      error: (message, meta) => logged.push({ message, meta }),
    };

    const secretErr = new Error('mongodb+srv://user:pass@cluster/db failed');
    const { statusCode, jsonBody } = invokeErrorHandler(secretErr, {
      logger: mockLogger,
    });

    assert.equal(statusCode, 500);
    assert.deepEqual(jsonBody, {
      success: false,
      message: 'Internal server error',
      requestId: 'test-req-id-1234',
    });
    assert.equal(jsonBody.stack, undefined);
    assert.equal(logged.length, 1);
    assert.equal(logged[0].meta.requestId, 'test-req-id-1234');
  });
});
