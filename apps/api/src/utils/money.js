import ApiError from './ApiError.js';

export const SUPPORTED_CURRENCIES = Object.freeze(['ETB']);

export const assertSupportedCurrency = (currency) => {
  if (typeof currency !== 'string') {
    throw ApiError.badRequest('Currency must be a valid ISO code');
  }

  const normalized = currency.trim().toUpperCase();
  if (!SUPPORTED_CURRENCIES.includes(normalized)) {
    throw ApiError.badRequest(
      `Unsupported currency "${currency}". Supported currencies: ${SUPPORTED_CURRENCIES.join(', ')}`
    );
  }

  return normalized;
};

export const assertValidMinorAmount = (amountMinor) => {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw ApiError.badRequest(
      'Amount must be a positive integer in minor units (no floating-point values)'
    );
  }

  return amountMinor;
};

/**
 * Formats integer minor units (scale 2) into an exact major decimal string without float drift.
 */
export const formatMinorToMajorString = (amountMinor) => {
  const valid = assertValidMinorAmount(amountMinor);
  const whole = Math.floor(valid / 100);
  const cents = String(valid % 100).padStart(2, '0');
  return `${whole}.${cents}`;
};

/**
 * Parses a gateway major decimal string/number (up to 2 decimal places) into integer minor units.
 */
export const parseMajorDecimalToMinor = (rawAmount) => {
  const str = String(rawAmount ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    return null;
  }

  const [wholePart, fracPart = ''] = str.split('.');
  const minor = Number(wholePart) * 100 + Number(fracPart.padEnd(2, '0'));
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
};
