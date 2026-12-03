import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@realtime/contracts';
import { AppError } from '../lib/errors.js';
import { verifyAccessToken } from '../lib/security.js';
import { prisma } from '../lib/prisma.js';

export interface AuthContext {
  userId: string;
  role: UserRole;
  deviceId: string;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing or invalid authorization header');
    }

    const token = header.slice(7).trim();
    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired');
    }

    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
      include: { user: { select: { status: true, role: true } } },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new AppError(401, 'SESSION_REVOKED', 'Session is no longer active');
    }

    if (session.user.status !== 'ACTIVE') {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'Account is suspended or deleted');
    }

    req.auth = {
      userId: payload.sub,
      role: session.user.role,
      deviceId: payload.deviceId,
      sessionId: payload.sessionId,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth || req.auth.role !== 'ADMIN') {
    return next(new AppError(403, 'FORBIDDEN', 'Admin privileges required'));
  }
  next();
}
