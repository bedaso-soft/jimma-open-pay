import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { z } from 'zod';
import { parseEnv } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';
import validate from '../../src/middleware/validate.js';
import ApiError from '../../src/utils/ApiError.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '5000',
  MONGODB_URI: 'mongodb://localhost:27017/jimma-open-pay-test',
  CLIENT_URL: 'http://localhost:5173',
  JWT_SECRET: 'test-secret-for-integration-tests-32-chars',
  LOG_LEVEL: 'silent',
});

const silentLogger = {
  error: () => {},
  warn: () => {},
  info: () => {},
  debug: () => {},
};

const withTestServer = async (appOptions, fn) => {
  const app = createApp({
    env: testEnv,
    logger: silentLogger,
    rateLimitOptions: { windowMs: 60_000, max: 100 },
    ...appOptions,
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.closeAllConnections?.();
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
};

describe('API foundation integration', () => {
  it('GET /api/health returns service and database status with request ID', async () => {
    await withTestServer(
      {
        getDatabaseStatus: () => 'connected',
        isDatabaseReady: () => true,
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/health`);
        const body = await res.json();

        assert.equal(res.status, 200);
        assert.equal(res.headers.get('x-powered-by'), null);
        assert.ok(res.headers.get('x-request-id'));
        assert.equal(body.success, true);
        assert.equal(body.data.status, 'ok');
        assert.equal(body.data.service, 'jimma-open-pay-api');
        assert.equal(body.data.environment, 'test');
        assert.equal(body.data.database, 'connected');
        assert.equal(body.requestId, res.headers.get('x-request-id'));
      }
    );
  });

  it('GET /api/ready returns 200 when database is ready and 503 when unavailable', async () => {
    await withTestServer(
      {
        getDatabaseStatus: () => 'connected',
        isDatabaseReady: () => true,
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/ready`);
        const body = await res.json();

        assert.equal(res.status, 200);
        assert.equal(body.success, true);
        assert.equal(body.data.status, 'ready');
      }
    );

    await withTestServer(
      {
        getDatabaseStatus: () => 'disconnected',
        isDatabaseReady: () => false,
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/ready`);
        const body = await res.json();

        assert.equal(res.status, 503);
        assert.equal(body.success, false);
        assert.equal(body.message, 'Service is not ready');
        assert.equal(body.data.status, 'not_ready');
        assert.equal(body.data.database, 'disconnected');
      }
    );
  });

  it('returns consistent 404 JSON for unknown routes', async () => {
    await withTestServer(
      {
        getDatabaseStatus: () => 'connected',
        isDatabaseReady: () => true,
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/unknown-endpoint`, {
          headers: { 'X-Request-Id': 'trace-404-check' },
        });
        const body = await res.json();

        assert.equal(res.status, 404);
        assert.equal(body.success, false);
        assert.equal(body.requestId, 'trace-404-check');
        assert.match(body.message, /Route not found/);
      }
    );
  });

  it('returns consistent 400 JSON for malformed JSON payloads', async () => {
    await withTestServer(
      {
        getDatabaseStatus: () => 'connected',
        isDatabaseReady: () => true,
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/health`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{"broken": ',
        });
        const body = await res.json();

        assert.equal(res.status, 400);
        assert.equal(body.success, false);
        assert.equal(body.message, 'Invalid JSON request body');
        assert.ok(body.requestId);
      }
    );
  });

  it('handles validation errors and Express 5 async errors via centralized error handler', async () => {
    await withTestServer(
      {
        getDatabaseStatus: () => 'connected',
        isDatabaseReady: () => true,
        registerExtraApiRoutes: (router) => {
          router.post(
            '/test-validation',
            validate({
              body: z.object({
                amountMinor: z.number().int().positive(),
                currency: z.literal('ETB'),
              }),
            }),
            (req, res) => {
              res.status(200).json({ success: true, data: req.body });
            }
          );

          router.get('/test-async-error', async () => {
            throw new ApiError(409, 'Async conflict error');
          });

          router.get('/test-unexpected-error', async () => {
            throw new Error('Sensitive internal failure');
          });
        },
      },
      async (baseUrl) => {
        const invalidRes = await fetch(`${baseUrl}/api/test-validation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amountMinor: -5, currency: 'USD' }),
        });
        const invalidBody = await invalidRes.json();

        assert.equal(invalidRes.status, 400);
        assert.equal(invalidBody.success, false);
        assert.equal(invalidBody.message, 'Validation failed');
        assert.equal(invalidBody.details.length, 2);

        const asyncErrRes = await fetch(`${baseUrl}/api/test-async-error`);
        const asyncErrBody = await asyncErrRes.json();
        assert.equal(asyncErrRes.status, 409);
        assert.equal(asyncErrBody.message, 'Async conflict error');

        const unexpectedRes = await fetch(`${baseUrl}/api/test-unexpected-error`);
        const unexpectedBody = await unexpectedRes.json();
        assert.equal(unexpectedRes.status, 500);
        assert.equal(unexpectedBody.message, 'Internal server error');
        assert.equal(unexpectedBody.stack, undefined);
      }
    );
  });

  it('enforces strict CORS origin allowlist', async () => {
    await withTestServer(
      {
        getDatabaseStatus: () => 'connected',
        isDatabaseReady: () => true,
      },
      async (baseUrl) => {
        const allowedRes = await fetch(`${baseUrl}/api/health`, {
          headers: { Origin: 'http://localhost:5173' },
        });
        assert.equal(allowedRes.status, 200);
        assert.equal(
          allowedRes.headers.get('access-control-allow-origin'),
          'http://localhost:5173'
        );

        const blockedRes = await fetch(`${baseUrl}/api/health`, {
          headers: { Origin: 'https://untrusted.example.com' },
        });
        const blockedBody = await blockedRes.json();
        assert.equal(blockedRes.status, 403);
        assert.equal(blockedBody.success, false);
        assert.equal(blockedBody.message, 'Origin not allowed by CORS');
        assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);
      }
    );
  });
});
