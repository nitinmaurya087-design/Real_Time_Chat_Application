import { Router } from 'express';
import { z } from 'zod';
import { createReportSchema } from '@realtime/validators';
import { prisma } from '../lib/prisma.js';
import { AppError, ok } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';

export const safetyRouter = Router();

safetyRouter.get('/blocks', requireAuth, async (req, res, next) => {
  try {
    const blocks = await prisma.block.findMany({
      where: { blockerId: req.auth!.userId },
      include: { blocked: { include: { profile: true } } },
    });
    ok(
      res,
      blocks.map((b) => ({
        userId: b.blocked.id,
        username: b.blocked.username,
        displayName: b.blocked.profile?.displayName ?? b.blocked.username,
        createdAt: b.createdAt.toISOString(),
      })),
    );
  } catch (err) {
    next(err);
  }
});

safetyRouter.post('/blocks', requireAuth, async (req, res, next) => {
  try {
    const { blockedUserId } = z.object({ blockedUserId: z.string().uuid() }).parse(req.body);
    if (blockedUserId === req.auth!.userId) {
      throw new AppError(400, 'INVALID_BLOCK', 'Cannot block yourself');
    }
    const block = await prisma.block.upsert({
      where: {
        blockerId_blockedId: { blockerId: req.auth!.userId, blockedId: blockedUserId },
      },
      update: {},
      create: { blockerId: req.auth!.userId, blockedId: blockedUserId },
    });
    ok(res, block, 201);
  } catch (err) {
    next(err);
  }
});

safetyRouter.delete('/blocks/:userId', requireAuth, async (req, res, next) => {
  try {
    await prisma.block.deleteMany({
      where: { blockerId: req.auth!.userId, blockedId: String(req.params.userId) },
    });
    ok(res, { unblocked: true });
  } catch (err) {
    next(err);
  }
});

safetyRouter.post('/reports', requireAuth, async (req, res, next) => {
  try {
    const input = createReportSchema.parse(req.body);
    const report = await prisma.report.create({
      data: {
        reporterId: req.auth!.userId,
        targetUserId: input.targetUserId ?? null,
        targetMessageId: input.targetMessageId ?? null,
        reason: input.reason,
      },
    });
    ok(res, report, 201);
  } catch (err) {
    next(err);
  }
});
