import bcrypt from 'bcryptjs';
import ApiError from '../../utils/ApiError.js';
import defaultLogger from '../../utils/logger.js';
import { serializeUser } from '../users/user.model.js';
import RefreshToken from './refresh-token.model.js';

// Pre-computed dummy hash to keep login verification timing consistent when email is unknown.
const DUMMY_PASSWORD_HASH =
  '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

export const createRefreshTokenRepository = () => ({
  async create(data) {
    const doc = await RefreshToken.create(data);
    return doc.toObject();
  },

  async findByTokenHash(tokenHash) {
    return RefreshToken.findOne({ tokenHash }).lean();
  },

  async markRotated(tokenId, { replacedByTokenId }) {
    return RefreshToken.findOneAndUpdate(
      { tokenId, revokedAt: null },
      {
        revokedAt: new Date(),
        revokedReason: 'rotated',
        replacedByTokenId,
      },
      { new: true }
    ).lean();
  },

  async revokeFamily(familyId, reason) {
    return RefreshToken.updateMany(
      { familyId, revokedAt: null },
      {
        revokedAt: new Date(),
        revokedReason: reason,
      }
    );
  },

  async revokeAllForUser(userId, reason) {
    return RefreshToken.updateMany(
      { userId, revokedAt: null },
      {
        revokedAt: new Date(),
        revokedReason: reason,
      }
    );
  },
});

export const createAuthService = ({
  env,
  userRepository,
  refreshTokenRepository = createRefreshTokenRepository(),
  tokenService,
  accountService,
  auditService,
  logger = defaultLogger,
}) => {
  const issueSessionTokens = async (user, { familyId, meta } = {}) => {
    const refresh = tokenService.signRefreshToken({
      userId: user._id ?? user.id,
      familyId,
    });

    await refreshTokenRepository.create({
      userId: user._id ?? user.id,
      tokenId: refresh.tokenId,
      tokenHash: refresh.tokenHash,
      familyId: refresh.familyId,
      expiresAt: refresh.expiresAt,
      userAgent: meta?.userAgent?.slice(0, 300) ?? null,
      ipAddress: meta?.ipAddress?.slice(0, 64) ?? null,
    });

    const access = tokenService.signAccessToken({
      userId: user._id ?? user.id,
      sessionId: refresh.familyId,
    });

    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt,
      refreshToken: refresh.token,
      refreshTokenExpiresAt: refresh.expiresAt,
      tokenType: 'Bearer',
    };
  };

  const register = async ({ fullName, email, phone, password, meta }) => {
    const normalizedEmail = email.toLowerCase().trim();
    const existingByEmail = await userRepository.findByEmail(normalizedEmail);
    if (existingByEmail) {
      throw ApiError.conflict('Email is already registered');
    }

    const normalizedPhone = phone ? phone.trim() : null;
    if (normalizedPhone) {
      const existingByPhone = await userRepository.findByPhone(normalizedPhone);
      if (existingByPhone) {
        throw ApiError.conflict('Phone number is already registered');
      }
    }

    const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
    const createdUser = await userRepository.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      passwordHash,
      status: 'active',
    });

    let personalAccount;
    let tokens;
    try {
      personalAccount = await accountService.ensurePersonalAccount(createdUser);
      tokens = await issueSessionTokens(createdUser, { meta });
    } catch (error) {
      await userRepository.deleteById?.(createdUser._id ?? createdUser.id);
      throw error;
    }

    logger.info('User registered', {
      userId: String(createdUser._id ?? createdUser.id),
    });

    await auditService?.recordEvent({
      action: 'auth.registered',
      actorType: 'user',
      actorUserId: String(createdUser._id ?? createdUser.id),
      accountId: personalAccount.id,
      resourceType: 'user',
      resourceId: String(createdUser._id ?? createdUser.id),
      ipAddress: meta?.ipAddress ?? null,
    });

    return {
      user: serializeUser(createdUser),
      personalAccount,
      tokens,
    };
  };

  const login = async ({ email, password, meta }) => {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await userRepository.findByEmail(normalizedEmail, {
      includePassword: true,
    });

    const passwordValid = await bcrypt.compare(
      password,
      user?.passwordHash || DUMMY_PASSWORD_HASH
    );

    if (!user || !passwordValid) {
      throw ApiError.unauthorized('Invalid email or password');
    }

    if (user.status !== 'active') {
      throw ApiError.forbidden('Account is suspended');
    }

    const updatedUser =
      (await userRepository.updateById(user._id ?? user.id, {
        lastLoginAt: new Date(),
      })) || user;

    const personalAccount = await accountService.ensurePersonalAccount(updatedUser);
    const tokens = await issueSessionTokens(updatedUser, { meta });

    logger.info('User logged in', {
      userId: String(updatedUser._id ?? updatedUser.id),
    });

    await auditService?.recordEvent({
      action: 'auth.logged_in',
      actorType: 'user',
      actorUserId: String(updatedUser._id ?? updatedUser.id),
      accountId: personalAccount.id,
      resourceType: 'user',
      resourceId: String(updatedUser._id ?? updatedUser.id),
      ipAddress: meta?.ipAddress ?? null,
    });

    return {
      user: serializeUser(updatedUser),
      personalAccount,
      tokens,
    };
  };

  const refresh = async ({ refreshToken, meta }) => {
    let payload;
    try {
      payload = tokenService.verifyRefreshToken(refreshToken);
    } catch {
      throw ApiError.unauthorized('Invalid or expired refresh token');
    }

    const tokenHash = tokenService.hashToken(refreshToken);
    const stored = await refreshTokenRepository.findByTokenHash(tokenHash);

    if (!stored) {
      throw ApiError.unauthorized('Refresh session not found');
    }

    if (stored.revokedAt) {
      await refreshTokenRepository.revokeFamily(
        stored.familyId,
        'token_reuse_detected'
      );
      logger.warn('Refresh token reuse detected; session family revoked', {
        userId: String(stored.userId),
        familyId: stored.familyId,
      });
      await auditService?.recordEvent({
        action: 'auth.token_reuse_detected',
        actorType: 'user',
        actorUserId: String(stored.userId),
        resourceType: 'refresh_token_family',
        resourceId: stored.familyId,
        ipAddress: meta?.ipAddress ?? null,
      });
      throw ApiError.unauthorized('Refresh token has been revoked');
    }

    if (new Date(stored.expiresAt) <= new Date()) {
      await refreshTokenRepository.revokeFamily(stored.familyId, 'expired');
      throw ApiError.unauthorized('Refresh token has expired');
    }

    const user = await userRepository.findById(payload.sub);
    if (!user || user.status !== 'active') {
      await refreshTokenRepository.revokeFamily(stored.familyId, 'account_inactive');
      throw ApiError.unauthorized('Account is unavailable');
    }

    const nextRefresh = tokenService.signRefreshToken({
      userId: user._id ?? user.id,
      familyId: stored.familyId,
    });

    await refreshTokenRepository.markRotated(stored.tokenId, {
      replacedByTokenId: nextRefresh.tokenId,
    });

    await refreshTokenRepository.create({
      userId: user._id ?? user.id,
      tokenId: nextRefresh.tokenId,
      tokenHash: nextRefresh.tokenHash,
      familyId: nextRefresh.familyId,
      expiresAt: nextRefresh.expiresAt,
      userAgent: meta?.userAgent?.slice(0, 300) ?? null,
      ipAddress: meta?.ipAddress?.slice(0, 64) ?? null,
    });

    const access = tokenService.signAccessToken({
      userId: user._id ?? user.id,
      sessionId: nextRefresh.familyId,
    });

    return {
      user: serializeUser(user),
      tokens: {
        accessToken: access.token,
        accessTokenExpiresAt: access.expiresAt,
        refreshToken: nextRefresh.token,
        refreshTokenExpiresAt: nextRefresh.expiresAt,
        tokenType: 'Bearer',
      },
    };
  };

  const logout = async ({ refreshToken, actorUserId = null }) => {
    let payload;
    try {
      payload = tokenService.verifyRefreshToken(refreshToken);
    } catch {
      throw ApiError.unauthorized('Invalid refresh token');
    }

    if (actorUserId && String(payload.sub) !== String(actorUserId)) {
      throw ApiError.forbidden('Cannot revoke another user session');
    }

    const tokenHash = tokenService.hashToken(refreshToken);
    const stored = await refreshTokenRepository.findByTokenHash(tokenHash);
    if (stored && !stored.revokedAt) {
      await refreshTokenRepository.revokeFamily(stored.familyId, 'logout');
    }

    return { loggedOut: true };
  };

  const logoutAll = async ({ userId }) => {
    await refreshTokenRepository.revokeAllForUser(userId, 'logout_all');
    logger.info('All refresh sessions revoked for user', {
      userId: String(userId),
    });
    await auditService?.recordEvent({
      action: 'auth.logged_out_all',
      actorType: 'user',
      actorUserId: String(userId),
      resourceType: 'user',
      resourceId: String(userId),
    });
    return { loggedOutAll: true };
  };

  const changePassword = async ({ userId, currentPassword, newPassword }) => {
    if (currentPassword === newPassword) {
      throw ApiError.badRequest(
        'New password must be different from current password'
      );
    }

    const user = await userRepository.findById(userId, { includePassword: true });
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      throw ApiError.unauthorized('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
    await userRepository.updateById(userId, { passwordHash });
    await refreshTokenRepository.revokeAllForUser(userId, 'password_changed');

    logger.info('User password changed; active sessions revoked', {
      userId: String(userId),
    });
    await auditService?.recordEvent({
      action: 'auth.password_changed',
      actorType: 'user',
      actorUserId: String(userId),
      resourceType: 'user',
      resourceId: String(userId),
    });

    return { passwordChanged: true };
  };

  return {
    register,
    login,
    refresh,
    logout,
    logoutAll,
    changePassword,
  };
};
