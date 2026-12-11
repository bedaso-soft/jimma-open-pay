import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const DEFAULT_DEV_CLIENT_URL = 'http://localhost:5173';

const parseTrustProxy = (value) => {
  if (value === undefined || value === '' || value === 'false') {
    return false;
  }

  if (value === 'true') {
    return true;
  }

  if (/^\d+$/.test(value)) {
    const hops = Number.parseInt(value, 10);
    if (hops >= 0 && hops <= 10) {
      return hops;
    }
  }

  return Symbol.for('invalid_trust_proxy');
};

const parseAllowedOrigins = (rawClientUrl) => {
  const origins = rawClientUrl
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    return { error: 'CLIENT_URL must contain at least one valid origin' };
  }

  const normalized = [];
  for (const origin of origins) {
    if (origin === '*') {
      return { error: 'CLIENT_URL must not contain wildcard "*"' };
    }

    try {
      const parsed = new URL(origin);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { error: `CLIENT_URL origin "${origin}" must use http or https` };
      }
      normalized.push(parsed.origin);
    } catch {
      return { error: `CLIENT_URL contains an invalid URL: "${origin}"` };
    }
  }

  return { origins: [...new Set(normalized)] };
};

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().trim().optional(),
  MONGODB_URL: z.string().trim().optional(),
  CLIENT_URL: z.string().trim().optional(),
  JWT_SECRET: z.string().trim().min(1, 'JWT_SECRET is required'),
  JWT_REFRESH_SECRET: z.string().trim().min(1).optional(),
  JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().trim().min(1).default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).optional(),
  PROVIDER_CREDENTIALS_KEY: z.string().trim().min(32).optional(),
  ALLOW_MOCK_PROVIDER: z.enum(['true', 'false']).optional(),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),
  TRUST_PROXY: z.string().trim().optional(),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug', 'silent']).optional(),
});

export const parseEnv = (rawEnv = process.env) => {
  const parsed = rawEnvSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      path: issue.path.join('.') || 'env',
      message: issue.message,
    }));
    const error = new Error(
      `Invalid environment configuration: ${details
        .map((item) => `${item.path}: ${item.message}`)
        .join('; ')}`
    );
    error.details = details;
    throw error;
  }

  const data = parsed.data;
  const issues = [];

  const mongoUri = data.MONGODB_URI || data.MONGODB_URL;
  const usedDeprecatedMongoUrl = !data.MONGODB_URI && Boolean(data.MONGODB_URL);

  if (!mongoUri) {
    issues.push({ path: 'MONGODB_URI', message: 'MONGODB_URI is required' });
  } else if (!/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
    issues.push({
      path: 'MONGODB_URI',
      message: 'MONGODB_URI must start with mongodb:// or mongodb+srv://',
    });
  }

  if (data.NODE_ENV === 'production' && data.JWT_SECRET.length < 32) {
    issues.push({
      path: 'JWT_SECRET',
      message: 'JWT_SECRET must be at least 32 characters in production',
    });
  }

  if (data.NODE_ENV === 'production') {
    if (!data.PROVIDER_CREDENTIALS_KEY) {
      issues.push({
        path: 'PROVIDER_CREDENTIALS_KEY',
        message:
          'PROVIDER_CREDENTIALS_KEY (at least 32 characters) is required in production',
      });
    } else if (data.PROVIDER_CREDENTIALS_KEY === data.JWT_SECRET) {
      issues.push({
        path: 'PROVIDER_CREDENTIALS_KEY',
        message:
          'PROVIDER_CREDENTIALS_KEY must be separate from JWT_SECRET in production',
      });
    }
  }

  const rawClientUrl =
    data.CLIENT_URL && data.CLIENT_URL.length > 0
      ? data.CLIENT_URL
      : data.NODE_ENV === 'production'
        ? ''
        : DEFAULT_DEV_CLIENT_URL;

  let allowedOrigins = [];
  if (!rawClientUrl) {
    issues.push({
      path: 'CLIENT_URL',
      message: 'CLIENT_URL is required in production',
    });
  } else {
    const originResult = parseAllowedOrigins(rawClientUrl);
    if (originResult.error) {
      issues.push({ path: 'CLIENT_URL', message: originResult.error });
    } else {
      allowedOrigins = originResult.origins;
    }
  }

  const trustProxy = parseTrustProxy(data.TRUST_PROXY);
  if (typeof trustProxy === 'symbol') {
    issues.push({
      path: 'TRUST_PROXY',
      message: 'TRUST_PROXY must be "false", "true", or an integer between 0 and 10',
    });
  }

  if (issues.length > 0) {
    const error = new Error(
      `Invalid environment configuration: ${issues
        .map((item) => `${item.path}: ${item.message}`)
        .join('; ')}`
    );
    error.details = issues;
    throw error;
  }

  return Object.freeze({
    NODE_ENV: data.NODE_ENV,
    PORT: data.PORT,
    MONGODB_URI: mongoUri,
    USED_DEPRECATED_MONGODB_URL: usedDeprecatedMongoUrl,
    CLIENT_URL: rawClientUrl,
    ALLOWED_ORIGINS: Object.freeze(allowedOrigins),
    JWT_SECRET: data.JWT_SECRET,
    JWT_REFRESH_SECRET: data.JWT_REFRESH_SECRET || data.JWT_SECRET,
    JWT_ACCESS_EXPIRES_IN: data.JWT_ACCESS_EXPIRES_IN,
    JWT_REFRESH_EXPIRES_IN: data.JWT_REFRESH_EXPIRES_IN,
    BCRYPT_ROUNDS: data.BCRYPT_ROUNDS ?? (data.NODE_ENV === 'test' ? 10 : 12),
    PROVIDER_CREDENTIALS_KEY: data.PROVIDER_CREDENTIALS_KEY ?? null,
    ALLOW_MOCK_PROVIDER:
      data.ALLOW_MOCK_PROVIDER !== undefined
        ? data.ALLOW_MOCK_PROVIDER === 'true'
        : data.NODE_ENV !== 'production',
    RATE_LIMIT_WINDOW_MS: data.RATE_LIMIT_WINDOW_MS,
    RATE_LIMIT_MAX: data.RATE_LIMIT_MAX,
    TRUST_PROXY: trustProxy,
    LOG_LEVEL:
      data.LOG_LEVEL ||
      (data.NODE_ENV === 'test'
        ? 'silent'
        : data.NODE_ENV === 'production'
          ? 'info'
          : 'debug'),
  });
};

let cachedEnv = null;

export const loadEnv = ({ loadDotenv = true, forceReload = false } = {}) => {
  if (cachedEnv && !forceReload) {
    return cachedEnv;
  }

  if (loadDotenv && process.env.NODE_ENV !== 'test') {
    const envPath = path.resolve(import.meta.dirname, '../../.env');
    dotenv.config({ path: envPath, quiet: true });
  }

  cachedEnv = parseEnv(process.env);
  return cachedEnv;
};

export const getEnv = () => {
  if (!cachedEnv) {
    return loadEnv();
  }
  return cachedEnv;
};
