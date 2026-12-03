import { Router } from 'express';
import { z } from 'zod';
import { createStatusSchema } from '@realtime/validators';
import { prisma } from '../lib/prisma.js';
import { AppError, ok } from '../lib/errors.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { verifyActiveMembership } from '../services/conversationService.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const items = await prisma.notification.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    ok(res, { notifications: items });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/:id/read', requireAuth, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.auth!.userId },
      data: { readAt: new Date() },
    });
    ok(res, { read: true });
  } catch (err) {
    next(err);
  }
});

export const statusesRouter = Router();

statusesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const myId = req.auth!.userId;
    const now = new Date();
    const statuses = await prisma.status.findMany({
      where: { expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { include: { profile: true } },
        views: { select: { viewerId: true } },
      },
    });

    ok(
      res,
      statuses.map((s) => ({
        id: s.id,
        userId: s.userId,
        username: s.user.username,
        displayName: s.user.profile?.displayName ?? s.user.username,
        avatarKey: s.user.profile?.avatarKey ?? null,
        mediaKey: s.mediaKey,
        caption: s.caption,
        backgroundColor: s.backgroundColor,
        expiresAt: s.expiresAt.toISOString(),
        createdAt: s.createdAt.toISOString(),
        viewCount: s.views.length,
        viewedByMe: s.views.some((v) => v.viewerId === myId),
      })),
    );
  } catch (err) {
    next(err);
  }
});

statusesRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const input = createStatusSchema.parse(req.body);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const status = await prisma.status.create({
      data: {
        userId: req.auth!.userId,
        mediaKey: input.mediaKey ?? null,
        caption: input.caption ?? null,
        backgroundColor: input.backgroundColor ?? '#0EA5E9',
        expiresAt,
      },
    });
    ok(res, status, 201);
  } catch (err) {
    next(err);
  }
});

statusesRouter.post('/:id/view', requireAuth, async (req, res, next) => {
  try {
    const statusId = String(req.params.id);
    await prisma.statusView.upsert({
      where: { statusId_viewerId: { statusId, viewerId: req.auth!.userId } },
      update: {},
      create: { statusId, viewerId: req.auth!.userId },
    });
    ok(res, { viewed: true });
  } catch (err) {
    next(err);
  }
});

statusesRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    await prisma.status.deleteMany({
      where: { id: String(req.params.id), userId: req.auth!.userId },
    });
    ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

export const callsRouter = Router();

callsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const calls = await prisma.call.findMany({
      where: {
        conversation: {
          members: { some: { userId, leftAt: null } },
        },
      },
      orderBy: { startedAt: 'desc' },
      take: 50,
    });
    ok(res, { calls });
  } catch (err) {
    next(err);
  }
});

callsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const { conversationId, callType } = z
      .object({ conversationId: z.string().uuid(), callType: z.enum(['VOICE', 'VIDEO']) })
      .parse(req.body);

    await verifyActiveMembership(conversationId, req.auth!.userId);
    const call = await prisma.call.create({
      data: {
        conversationId,
        callerId: req.auth!.userId,
        callType,
        status: 'RINGING',
      },
    });
    ok(res, call, 201);
  } catch (err) {
    next(err);
  }
});

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/users', async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    const users = await prisma.user.findMany({
      where: q
        ? { username: { contains: q.toLowerCase(), mode: 'insensitive' } }
        : undefined,
      take: 50,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        username: true,
        role: true,
        status: true,
        createdAt: true,
        profile: { select: { displayName: true } },
      },
    });
    ok(res, { users });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/users/:id/suspend', async (req, res, next) => {
  try {
    const targetId = String(req.params.id);
    if (targetId === req.auth!.userId) {
      throw new AppError(400, 'INVALID_ACTION', 'Cannot suspend yourself');
    }
    await prisma.$transaction([
      prisma.user.update({ where: { id: targetId }, data: { status: 'SUSPENDED' } }),
      prisma.session.updateMany({ where: { userId: targetId, revokedAt: null }, data: { revokedAt: new Date() } }),
      prisma.auditLog.create({
        data: {
          actorId: req.auth!.userId,
          action: 'USER_SUSPENDED',
          targetType: 'USER',
          targetId,
        },
      }),
    ]);
    ok(res, { suspended: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/users/:id/restore', async (req, res, next) => {
  try {
    const targetId = String(req.params.id);
    await prisma.$transaction([
      prisma.user.update({ where: { id: targetId }, data: { status: 'ACTIVE' } }),
      prisma.auditLog.create({
        data: {
          actorId: req.auth!.userId,
          action: 'USER_RESTORED',
          targetType: 'USER',
          targetId,
        },
      }),
    ]);
    ok(res, { restored: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/reports', async (_req, res, next) => {
  try {
    const reports = await prisma.report.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    ok(res, { reports });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/reports/:id', async (req, res, next) => {
  try {
    const { status, resolutionNote } = z
      .object({
        status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED']),
        resolutionNote: z.string().max(500).optional(),
      })
      .parse(req.body);
    const updated = await prisma.report.update({
      where: { id: String(req.params.id) },
      data: { status, resolutionNote },
    });
    ok(res, updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/health', async (_req, res, next) => {
  try {
    const [usersCount, conversationsCount, messagesCount, openReports] = await Promise.all([
      prisma.user.count(),
      prisma.conversation.count(),
      prisma.message.count(),
      prisma.report.count({ where: { status: 'OPEN' } }),
    ]);
    ok(res, { usersCount, conversationsCount, messagesCount, openReports });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    ok(res, { logs });
  } catch (err) {
    next(err);
  }
});
