import crypto from 'node:crypto';

const SAFE_REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;

export const isValidRequestId = (value) =>
  typeof value === 'string' && SAFE_REQUEST_ID_PATTERN.test(value);

const requestId = (req, res, next) => {
  const incomingId = req.get('x-request-id');
  const id = isValidRequestId(incomingId) ? incomingId : crypto.randomUUID();

  req.id = id;
  res.setHeader('X-Request-Id', id);

  next();
};

export default requestId;
