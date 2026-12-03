import { Router } from 'express';
import {
  createDirectConversationSchema,
  sendMessageSchema,
  updateConversationMetaSchema,
} from '@realtime/validators';
import { prisma } from '../lib/prisma.js';
import { ok } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';
import {
  formatMessageDTO,
  getFormattedConversation,
  getOrCreateDirectConversation,
  messageInclude,
  verifyActiveMembership,
} from '../services/conversationService.js';
import { persistAndBroadcastMessage } from '../services/messageService.js';

export const conversationsRouter = Router();

conversationsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const memberships = await prisma.conversationMember.findMany({
      where: { userId, leftAt: null },
      select: { conversationId: true },
    });

    const conversations = await Promise.all(
      memberships.map((m) => getFormattedConversation(m.conversationId, userId)),
    );

    conversations.sort((a, b) => {
      if (a.pinnedAt && !b.pinnedAt) return -1;
      if (!a.pinnedAt && b.pinnedAt) return 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    ok(res, { conversations });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post('/direct', requireAuth, async (req, res, next) => {
  try {
    const { targetUserId } = createDirectConversationSchema.parse(req.body);
    const conversation = await getOrCreateDirectConversation(req.auth!.userId, targetUserId);
    ok(res, conversation);
  } catch (err) {
    next(err);
  }
});

conversationsRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const conversation = await getFormattedConversation(String(req.params.id), req.auth!.userId);
    ok(res, conversation);
  } catch (err) {
    next(err);
  }
});

conversationsRouter.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const conversationId = String(req.params.id);
    const userId = req.auth!.userId;
    const input = updateConversationMetaSchema.parse(req.body);
    await verifyActiveMembership(conversationId, userId);

    const data: {
      mutedUntil?: Date | null;
      archivedAt?: Date | null;
      pinnedAt?: Date | null;
    } = {};

    if (input.muted !== undefined) {
      data.mutedUntil = input.muted ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) : null;
    }
    if (input.archived !== undefined) {
      data.archivedAt = input.archived ? new Date() : null;
    }
    if (input.pinned !== undefined) {
      data.pinnedAt = input.pinned ? new Date() : null;
    }

    await prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data,
    });

    const updated = await getFormattedConversation(conversationId, userId);
    ok(res, updated);
  } catch (err) {
    next(err);
  }
});

conversationsRouter.get('/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const conversationId = String(req.params.id);
    const userId = req.auth!.userId;
    await verifyActiveMembership(conversationId, userId);

    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const cursorSeq = req.query.cursor ? Number(req.query.cursor) : undefined;

    const messages = await prisma.message.findMany({
      where: {
        conversationId,
        ...(cursorSeq ? { sequence: { lt: cursorSeq } } : {}),
        NOT: { deletedForUserIds: { has: userId } },
      },
      orderBy: { sequence: 'desc' },
      take: limit,
      include: messageInclude,
    });

    const ordered = messages.reverse().map(formatMessageDTO);
    const nextCursor = messages.length === limit ? ordered[0]?.sequence ?? null : null;

    ok(res, { messages: ordered, nextCursor });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post('/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const conversationId = String(req.params.id);
    const input = sendMessageSchema.parse(req.body);
    const { message, deduplicated } = await persistAndBroadcastMessage(req.auth!.userId, {
      conversationId,
      ...input,
    });
    ok(res, { message, deduplicated }, deduplicated ? 200 : 201);
  } catch (err) {
    next(err);
  }
});

conversationsRouter.get('/:id/messages/search', requireAuth, async (req, res, next) => {
  try {
    const conversationId = String(req.params.id);
    const userId = req.auth!.userId;
    await verifyActiveMembership(conversationId, userId);

    const q = String(req.query.q ?? '').trim();
    if (!q) return ok(res, { messages: [] });

    const matches = await prisma.message.findMany({
      where: {
        conversationId,
        deletedForEveryoneAt: null,
        NOT: { deletedForUserIds: { has: userId } },
        body: { contains: q, mode: 'insensitive' },
      },
      orderBy: { sequence: 'desc' },
      take: 40,
      include: messageInclude,
    });

    ok(res, { messages: matches.map(formatMessageDTO) });
  } catch (err) {
    next(err);
  }
});
