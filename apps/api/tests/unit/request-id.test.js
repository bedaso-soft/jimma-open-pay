import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import requestId, { isValidRequestId } from '../../src/middleware/request-id.js';

const createMockRes = () => {
  const headers = {};
  return {
    headers,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
  };
};

describe('requestId middleware', () => {
  it('generates a UUID when x-request-id header is missing', () => {
    const req = { get: () => undefined };
    const res = createMockRes();
    let called = false;

    requestId(req, res, () => {
      called = true;
    });

    assert.equal(called, true);
    assert.match(req.id, /^[0-9a-f-]{36}$/i);
    assert.equal(res.headers['x-request-id'], req.id);
  });

  it('preserves a valid incoming x-request-id header', () => {
    const incoming = 'req-trace_2026-0001';
    const req = { get: () => incoming };
    const res = createMockRes();

    requestId(req, res, () => {});

    assert.equal(req.id, incoming);
    assert.equal(res.headers['x-request-id'], incoming);
  });

  it('rejects unsafe or malformed incoming x-request-id headers', () => {
    assert.equal(isValidRequestId('short'), false);
    assert.equal(isValidRequestId('bad id with spaces\n'), false);

    const req = { get: () => '<script>alert(1)</script>' };
    const res = createMockRes();

    requestId(req, res, () => {});

    assert.notEqual(req.id, '<script>alert(1)</script>');
    assert.match(req.id, /^[0-9a-f-]{36}$/i);
  });
});
