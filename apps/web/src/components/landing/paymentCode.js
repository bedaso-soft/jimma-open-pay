const PUBLIC_CODE_PATTERN = /^[A-Za-z0-9_-]{4,64}$/;

/**
 * Extracts and validates a Jimma Open Pay publicCode from a bare code,
 * `/pay/:publicCode` path, or full checkout URL.
 */
export const extractPublicCode = (rawInput) => {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return { error: 'Enter a payment request code or checkout link.' };
  }

  let candidate;

  if (/^https?:\/\//i.test(trimmed)) {
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch {
      return { error: 'Enter a valid payment URL or public code.' };
    }

    const match = parsed.pathname.match(/\/pay\/([^/?#]+)/i);
    if (!match) {
      return {
        error: 'Payment URL must include a /pay/:code path (e.g. /pay/jop_abc123).',
      };
    }
    candidate = decodeURIComponent(match[1]);
  } else if (trimmed.includes('/')) {
    const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    const pathWithoutQuery = normalizedPath.split(/[?#]/)[0];
    const match = pathWithoutQuery.match(/^\/?pay\/([^/]+)\/?$/i);
    if (!match) {
      return {
        error: 'Path must match /pay/:code or be a standalone payment code.',
      };
    }
    candidate = decodeURIComponent(match[1]);
  } else {
    candidate = trimmed;
  }

  if (!PUBLIC_CODE_PATTERN.test(candidate)) {
    return {
      error:
        'Invalid payment code format. Codes use 4–64 letters, numbers, underscores, or hyphens.',
    };
  }

  return { publicCode: candidate };
};
