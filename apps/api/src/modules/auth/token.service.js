import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

const ISSUER = 'jimma-open-pay-api';
const ACCESS_AUDIENCE = 'jimma-open-pay-client';
const REFRESH_AUDIENCE = 'jimma-open-pay-refresh';

export const createTokenService = ({ env }) => {
  const hashToken = (rawToken) =>
    crypto.createHash('sha256').update(rawToken).digest('hex');

  const signAccessToken = ({ userId, sessionId }) => {
    const tokenId = crypto.randomUUID();
    const token = jwt.sign(
      {
        sub: String(userId),
        type: 'access',
        jti: tokenId,
        sid: String(sessionId),
      },
      env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: env.JWT_ACCESS_EXPIRES_IN,
        issuer: ISSUER,
        audience: ACCESS_AUDIENCE,
      }
    );

    const decoded = jwt.decode(token);
    return {
      token,
      tokenId,
      expiresAt: decoded?.exp ? new Date(decoded.exp * 1000) : null,
    };
  };

  const verifyAccessToken = (token) => {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: ACCESS_AUDIENCE,
    });

    if (!payload || typeof payload !== 'object' || payload.type !== 'access' || !payload.sub) {
      throw new Error('Invalid access token payload');
    }

    return payload;
  };

  const signRefreshToken = ({
    userId,
    familyId = crypto.randomUUID(),
    tokenId = crypto.randomUUID(),
  }) => {
    const token = jwt.sign(
      {
        sub: String(userId),
        type: 'refresh',
        jti: tokenId,
        familyId,
      },
      env.JWT_REFRESH_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: env.JWT_REFRESH_EXPIRES_IN,
        issuer: ISSUER,
        audience: REFRESH_AUDIENCE,
      }
    );

    const decoded = jwt.decode(token);
    return {
      token,
      tokenId,
      familyId,
      tokenHash: hashToken(token),
      expiresAt: decoded?.exp
        ? new Date(decoded.exp * 1000)
        : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    };
  };

  const verifyRefreshToken = (token) => {
    const payload = jwt.verify(token, env.JWT_REFRESH_SECRET, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: REFRESH_AUDIENCE,
    });

    if (
      !payload ||
      typeof payload !== 'object' ||
      payload.type !== 'refresh' ||
      !payload.sub ||
      !payload.jti ||
      !payload.familyId
    ) {
      throw new Error('Invalid refresh token payload');
    }

    return payload;
  };

  return {
    hashToken,
    signAccessToken,
    verifyAccessToken,
    signRefreshToken,
    verifyRefreshToken,
  };
};
