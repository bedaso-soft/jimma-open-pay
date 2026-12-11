import rateLimit from 'express-rate-limit';

const rateLimitHandler = (req, res, _next, options) => {
  res.status(options.statusCode).json({
    success: false,
    message: 'Too many requests, please try again later',
    requestId: req.id ?? null,
  });
};

export const createApiRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 300,
} = {}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (req) => req.path === '/health' || req.path === '/ready',
    handler: rateLimitHandler,
  });

export const createAuthRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 20,
} = {}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: rateLimitHandler,
  });

export const createCheckoutRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 60,
} = {}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: rateLimitHandler,
  });

export const createWebhookRateLimiter = ({
  windowMs = 60 * 1000,
  max = 120,
} = {}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: rateLimitHandler,
  });

export default createApiRateLimiter;
