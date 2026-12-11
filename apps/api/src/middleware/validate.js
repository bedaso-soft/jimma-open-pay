import ApiError from '../utils/ApiError.js';

const formatZodIssues = (location, issues) =>
  issues.map((issue) => ({
    location,
    path: issue.path.join('.') || location,
    message: issue.message,
    code: issue.code,
  }));

const validate = (schemas = {}) => {
  const { body, query, params } = schemas;

  return (req, res, next) => {
    const details = [];
    const validated = { ...(req.validated || {}) };

    if (params) {
      const result = params.safeParse(req.params ?? {});
      if (!result.success) {
        details.push(...formatZodIssues('params', result.error.issues));
      } else {
        validated.params = result.data;
        req.params = result.data;
      }
    }

    if (query) {
      const result = query.safeParse(req.query ?? {});
      if (!result.success) {
        details.push(...formatZodIssues('query', result.error.issues));
      } else {
        // Express 5 defines req.query as a read-only getter on IncomingMessage;
        // expose parsed query values on req.validated.query rather than mutating req.query.
        validated.query = result.data;
      }
    }

    if (body) {
      const targetBody = req.body === undefined ? {} : req.body;
      const result = body.safeParse(targetBody);
      if (!result.success) {
        details.push(...formatZodIssues('body', result.error.issues));
      } else {
        validated.body = result.data;
        req.body = result.data;
      }
    }

    if (details.length > 0) {
      return next(new ApiError(400, 'Validation failed', details));
    }

    req.validated = validated;
    return next();
  };
};

export default validate;
