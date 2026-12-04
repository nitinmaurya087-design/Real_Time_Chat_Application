import crypto from 'node:crypto';
import { Router } from 'express';
import {
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
} from '@realtime/validators';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError, ok } from '../lib/errors.js';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_DAYS,
  hashPassword,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../lib/security.js';
import { emailProvider } from '../lib/adapters.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

function formatAuthUser(user: {
  id: string;
  username: string;
  email: string | null;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  emailVerifiedAt: Date | null;
  profile: {
    userId: string;
    displayName: string;
    avatarKey: string | null;
    bio: string | null;
    lastSeenVisibility: 'EVERYONE' | 'CONTACTS' | 'NOBODY';
    avatarVisibility: 'EVERYONE' | 'CONTACTS' | 'NOBODY';
    aboutVisibility: 'EVERYONE' | 'CONTACTS' | 'NOBODY';
    readReceiptsEnabled: boolean;
  } | null;
}) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    status: user.status,
    emailVerified: Boolean(user.emailVerifiedAt),
    profile: user.profile ?? {
      userId: user.id,
      displayName: user.username,
      avatarKey: null,
      bio: null,
      lastSeenVisibility: 'EVERYONE' as const,
      avatarVisibility: 'EVERYONE' as const,
      aboutVisibility: 'EVERYONE' as const,
      readReceiptsEnabled: true,
    },
  };
}

authRouter.post('/guest', async (req, res, next) => {
  try {
    const { deviceName, platform } = z
      .object({
        deviceName: z.string().trim().min(1).max(80).default('Guest Browser'),
        platform: z.enum(['WEB', 'ANDROID', 'OTHER']).default('WEB'),
      })
      .parse(req.body ?? {});

    const suffix = crypto.randomBytes(4).toString('hex');
    const username = `guest_${suffix}`;
    const displayName = `Guest ${suffix.slice(0, 4).toUpperCase()}`;
    const passwordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username,
          email: null,
          passwordHash,
          profile: {
            create: {
              displayName,
              bio: 'Guest session on REALTIME',
            },
          },
        },
        include: { profile: true },
      });

      const device = await tx.device.create({
        data: { userId: user.id, deviceName, platform },
      });

      const sessionId = crypto.randomUUID();
      const refreshToken = signRefreshToken({
        sub: user.id,
        deviceId: device.id,
        sessionId,
      });

      await tx.session.create({
        data: {
          id: sessionId,
          userId: user.id,
          deviceId: device.id,
          refreshTokenHash: hashToken(refreshToken),
          expiresAt,
        },
      });

      const accessToken = signAccessToken({
        sub: user.id,
        role: user.role,
        deviceId: device.id,
        sessionId,
      });

      return { user, device, accessToken, refreshToken };
    });

    ok(
      res,
      {
        user: formatAuthUser(result.user),
        tokens: {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
          deviceId: result.device.id,
        },
      },
      201,
    );
  } catch (err) {
    next(err);
  }
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ username: input.username }, { email: input.email }],
      },
    });
    if (existing) {
      throw new AppError(409, 'ACCOUNT_EXISTS', 'Username or email is already registered');
    }

    const passwordHash = await hashPassword(input.password);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
    const rawVerifyToken = crypto.randomBytes(24).toString('hex');

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: input.username,
          email: input.email,
          passwordHash,
          profile: {
            create: {
              displayName: input.displayName,
            },
          },
        },
        include: { profile: true },
      });

      const device = await tx.device.create({
        data: {
          userId: user.id,
          deviceName: input.deviceName,
          platform: input.platform,
        },
      });

      const sessionId = crypto.randomUUID();
      const refreshToken = signRefreshToken({
        sub: user.id,
        deviceId: device.id,
        sessionId,
      });

      await tx.session.create({
        data: {
          id: sessionId,
          userId: user.id,
          deviceId: device.id,
          refreshTokenHash: hashToken(refreshToken),
          expiresAt,
        },
      });

      await tx.verificationToken.create({
        data: {
          userId: user.id,
          type: 'EMAIL_VERIFY',
          tokenHash: hashToken(rawVerifyToken),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });

      const accessToken = signAccessToken({
        sub: user.id,
        role: user.role,
        deviceId: device.id,
        sessionId,
      });

      return { user, device, accessToken, refreshToken };
    });

    await emailProvider.sendVerificationEmail(input.email, rawVerifyToken);

    ok(
      res,
      {
        user: formatAuthUser(result.user),
        tokens: {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
          deviceId: result.device.id,
        },
      },
      201,
    );
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const identifier = input.identifier.toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: identifier }, { email: identifier }],
      },
      include: { profile: true },
    });

    if (!user || user.status === 'DELETED') {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username/email or password');
    }

    if (user.status === 'SUSPENDED') {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended');
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username/email or password');
    }

    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    const { device, accessToken, refreshToken } = await prisma.$transaction(async (tx) => {
      const dev = await tx.device.create({
        data: {
          userId: user.id,
          deviceName: input.deviceName,
          platform: input.platform,
        },
      });

      const sessionId = crypto.randomUUID();
      const rt = signRefreshToken({
        sub: user.id,
        deviceId: dev.id,
        sessionId,
      });

      await tx.session.create({
        data: {
          id: sessionId,
          userId: user.id,
          deviceId: dev.id,
          refreshTokenHash: hashToken(rt),
          expiresAt,
        },
      });

      const at = signAccessToken({
        sub: user.id,
        role: user.role,
        deviceId: dev.id,
        sessionId,
      });

      return { device: dev, accessToken: at, refreshToken: rt };
    });

    ok(res, {
      user: formatAuthUser(user),
      tokens: {
        accessToken,
        refreshToken,
        expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
        deviceId: device.id,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const input = refreshSchema.parse(req.body);
    let payload;
    try {
      payload = verifyRefreshToken(input.refreshToken);
    } catch {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
    }

    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
      include: { user: true },
    });

    if (!session || session.user.status !== 'ACTIVE') {
      throw new AppError(401, 'SESSION_INVALID', 'Session not found or inactive');
    }

    const incomingHash = hashToken(input.refreshToken);

    // Token reuse detection: if session is revoked or hash doesn't match, revoke all sessions for safety
    if (session.revokedAt || session.refreshTokenHash !== incomingHash) {
      await prisma.session.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Refresh token reuse detected; all sessions revoked');
    }

    if (session.expiresAt < new Date()) {
      throw new AppError(401, 'SESSION_EXPIRED', 'Refresh session expired');
    }

    const newRefreshToken = signRefreshToken({
      sub: session.userId,
      deviceId: session.deviceId,
      sessionId: session.id,
    });
    const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.session.update({
        where: { id: session.id },
        data: {
          refreshTokenHash: hashToken(newRefreshToken),
          expiresAt: newExpiresAt,
        },
      }),
      prisma.device.update({
        where: { id: session.deviceId },
        data: { lastActiveAt: new Date() },
      }),
    ]);

    const accessToken = signAccessToken({
      sub: session.userId,
      role: session.user.role,
      deviceId: session.deviceId,
      sessionId: session.id,
    });

    ok(res, {
      accessToken,
      refreshToken: newRefreshToken,
      expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
      deviceId: session.deviceId,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await prisma.session.update({
      where: { id: req.auth!.sessionId },
      data: { revokedAt: new Date() },
    });
    ok(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout-all', requireAuth, async (req, res, next) => {
  try {
    await prisma.$transaction([
      prisma.session.updateMany({
        where: { userId: req.auth!.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      prisma.device.updateMany({
        where: { userId: req.auth!.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    ok(res, { loggedOutAll: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/verify-email', async (req, res, next) => {
  try {
    const { token } = z.object({ token: z.string().min(10) }).parse(req.body);
    const record = await prisma.verificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!record || record.type !== 'EMAIL_VERIFY' || record.usedAt || record.expiresAt < new Date()) {
      throw new AppError(400, 'INVALID_TOKEN', 'Verification token is invalid or expired');
    }

    await prisma.$transaction([
      prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      }),
    ]);

    ok(res, { verified: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && user.status === 'ACTIVE') {
      const rawToken = crypto.randomBytes(24).toString('hex');
      await prisma.verificationToken.create({
        data: {
          userId: user.id,
          type: 'PASSWORD_RESET',
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      await emailProvider.sendPasswordResetEmail(email, rawToken);
    }
    ok(res, {
      message: 'If an account with that email exists, a reset instruction has been issued.',
      providerConfigured: emailProvider.isConfigured(),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', async (req, res, next) => {
  try {
    const { token, newPassword } = resetPasswordSchema.parse(req.body);
    const record = await prisma.verificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!record || record.type !== 'PASSWORD_RESET' || record.usedAt || record.expiresAt < new Date()) {
      throw new AppError(400, 'INVALID_TOKEN', 'Reset token is invalid or expired');
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.$transaction([
      prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      prisma.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    ok(res, { passwordReset: true });
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/account', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          status: 'DELETED',
          deletedAt: new Date(),
          email: null,
          phone: null,
          username: `deleted_${userId.slice(0, 8)}`,
        },
      }),
      prisma.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      prisma.device.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});
