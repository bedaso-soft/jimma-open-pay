import ApiError from '../utils/ApiError.js';

const extractBearerToken = (authorizationHeader) => {
  if (typeof authorizationHeader !== 'string') {
    return null;
  }

  const parts = authorizationHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return null;
  }

  return parts[1];
};

export const createAuthenticateMiddleware = ({ tokenService, userService }) => {
  return async (req, _res, next) => {
    const token = extractBearerToken(req.get('authorization'));
    if (!token) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    let payload;
    try {
      payload = tokenService.verifyAccessToken(token);
    } catch {
      return next(ApiError.unauthorized('Invalid or expired access token'));
    }

    const user = await userService.getActiveUserById(payload.sub);
    if (!user) {
      return next(ApiError.unauthorized('Authentication account is unavailable'));
    }

    req.user = user;
    req.auth = {
      tokenId: payload.jti ?? null,
      sessionId: payload.sid ?? null,
    };

    return next();
  };
};

export const createOptionalAuthenticateMiddleware = ({
  tokenService,
  userService,
}) => {
  return async (req, _res, next) => {
    const rawHeader = req.get('authorization');
    if (!rawHeader) {
      req.user = null;
      return next();
    }

    const token = extractBearerToken(rawHeader);
    if (!token) {
      return next(ApiError.unauthorized('Invalid authorization header format'));
    }

    let payload;
    try {
      payload = tokenService.verifyAccessToken(token);
    } catch {
      return next(ApiError.unauthorized('Invalid or expired access token'));
    }

    const user = await userService.getActiveUserById(payload.sub);
    if (!user) {
      return next(ApiError.unauthorized('Authentication account is unavailable'));
    }

    req.user = user;
    req.auth = {
      tokenId: payload.jti ?? null,
      sessionId: payload.sid ?? null,
    };

    return next();
  };
};
