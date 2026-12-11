import crypto from 'node:crypto';
import ApiError from '../../../utils/ApiError.js';

const readHeaderCaseInsensitive = (headers = {}, targetName) => {
  const target = targetName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
};

/**
 * Verifies an HMAC-SHA256 hex webhook signature using constant-time comparison.
 */
export const assertHmacSha256Signature = ({
  headers = {},
  headerNames = [],
  payload,
  rawBody,
  secret,
  providerLabel,
}) => {
  if (!secret) {
    return;
  }

  let suppliedSignature;
  for (const name of headerNames) {
    const val = readHeaderCaseInsensitive(headers, name);
    if (typeof val === 'string' && val.trim()) {
      suppliedSignature = val.trim();
      break;
    }
  }

  if (!suppliedSignature) {
    throw ApiError.unauthorized(`Missing ${providerLabel} webhook signature header`);
  }

  const message =
    typeof rawBody === 'string' && rawBody.length > 0
      ? rawBody
      : JSON.stringify(payload ?? {});

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(message)
    .digest('hex');

  const normalizedSupplied = suppliedSignature.replace(/^sha256=/i, '').toLowerCase();
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const suppliedBuf = Buffer.from(normalizedSupplied, 'utf8');

  if (
    expectedBuf.length !== suppliedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, suppliedBuf)
  ) {
    throw ApiError.unauthorized(`Invalid ${providerLabel} webhook signature`);
  }
};
