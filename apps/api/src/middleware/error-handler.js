import { ZodError } from 'zod';
import ApiError from '../utils/ApiError.js';
import defaultLogger from '../utils/logger.js';

const normalizeError = (err) => {
  if (err instanceof ApiError) {
    return err;
  }

  if (
    (err instanceof SyntaxError && err.status === 400 && 'body' in err) ||
    err?.type === 'entity.parse.failed'
  ) {
    return new ApiError(400, 'Invalid JSON request body');
  }

  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return new ApiError(413, 'Request payload too large');
  }

  if (err instanceof ZodError || err?.name === 'ZodError') {
    const details = Array.isArray(err.issues)
      ? err.issues.map((issue) => ({
          path: issue.path.join('.') || 'request',
          message: issue.message,
          code: issue.code,
        }))
      : null;
    return new ApiError(400, 'Validation failed', details);
  }

  if (err?.name === 'ValidationError' && err?.errors && typeof err.errors === 'object') {
    const details = Object.values(err.errors).map((item) => ({
      path: item.path || 'field',
      message: item.message || 'Invalid value',
    }));
    return new ApiError(400, 'Validation failed', details);
  }

  if (err?.name === 'CastError') {
    return new ApiError(400, 'Invalid resource identifier');
  }

  const duplicateCode = err?.code ?? err?.cause?.code;
  if (duplicateCode === 11000) {
    const keyPattern = err?.keyPattern ?? err?.cause?.keyPattern;
    const fields =
      keyPattern && typeof keyPattern === 'object' ? Object.keys(keyPattern) : null;
    const details = fields?.length ? { fields } : null;
    return new ApiError(409, 'Resource already exists', details);
  }

  return new ApiError(500, 'Internal server error', null, false);
};

export const createErrorHandler = ({
  logger = defaultLogger,
} = {}) => {
  return (err, req, res, _next) => {
    const normalized = normalizeError(err);
    const statusCode =
      Number.isInteger(normalized.statusCode) &&
      normalized.statusCode >= 400 &&
      normalized.statusCode < 600
        ? normalized.statusCode
        : 500;

    const isServerError = statusCode >= 500;

    if (isServerError || !normalized.isOperational) {
      logger.error('Unhandled request error', {
        requestId: req.id ?? null,
        method: req.method,
        path: req.originalUrl,
        statusCode,
        error: err,
      });
    } else {
      logger.debug('Operational request error', {
        requestId: req.id ?? null,
        method: req.method,
        path: req.originalUrl,
        statusCode,
        message: normalized.message,
      });
    }

    const response = {
      success: false,
      message: isServerError ? 'Internal server error' : normalized.message,
      requestId: req.id ?? null,
    };

    if (!isServerError && normalized.details) {
      response.details = normalized.details;
    }

    res.status(statusCode).json(response);
  };
};

const errorHandler = createErrorHandler();

export default errorHandler;
