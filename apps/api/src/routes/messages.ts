import { Router } from 'express';
import { editMessageSchema, reactionSchema } from '@realtime/validators';
import { prisma } from '../lib/prisma.js';
import { AppError, ok } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { getSocketServer } from '../realtime/presence.js';
import {
  formatMessageDTO,
  messageInclude,
  verifyActiveMembership,
} from '../services/conversationService.js';

export const messagesRouter = Router();

messagesRouter.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const messageId = String(req.params.id);
    const userId = req.auth!.userId;
    const { body } = editMessageSchema.parse(req.body);

    const msg = await prisma.message.findUnique({ where: { id: messageId } });
    if (!msg) throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found');
    if (msg.senderId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'Only the sender can edit this message');
    }
    if (msg.deletedForEveryoneAt) {
      throw new AppError(400, 'MESSAGE_DELETED', 'Cannot edit a deleted message');
    }

    const updated = await prisma.message.update({
      where: { id: messageId },
      data: { body, editedAt: new Date() },
      include: messageInclude,
    });

    const dto = formatMessageDTO(updated);
    const io = getSocketServer();
    if (io) {
      io.to(`conv:${msg.conversationId}`).emit('message:updated', dto);
    }

    ok(res, dto);
  } catch (err) {
    next(err);
  }
});

messagesRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const messageId = String(req.params.id);
    const userId = req.auth!.userId;
    const scope = req.query.scope === 'everyone' ? 'everyone' : 'self';

    const msg = await prisma.message.findUnique({ where: { id: messageId } });
    if (!msg) throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found');
    await verifyActiveMembership(msg.conversationId, userId);

    if (scope === 'everyone') {
      if (msg.senderId !== userId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the sender can delete for everyone');
      }
      const updated = await prisma.message.update({
        where: { id: messageId },
        data: { deletedForEveryoneAt: new Date(), body: null },
        include: messageInclude,
      });
      const dto = formatMessageDTO(updated);
      getSocketServer()?.to(`conv:${msg.conversationId}`).emit('message:updated', dto);
      return ok(res, dto);
    }

    const updated = await prisma.message.update({
      where: { id: messageId },
      data: {
        deletedForUserIds: msg.deletedForUserIds.includes(userId)
          ? msg.deletedForUserIds
          : [...msg.deletedForUserIds, userId],
      },
      include: messageInclude,
    });
    ok(res, formatMessageDTO(updated));
  } catch (err) {
    next(err);
  }
});

messagesRouter.post('/:id/reactions', requireAuth, async (req, res, next) => {
  try {
    const messageId = String(req.params.id);
    const userId = req.auth!.userId;
    const { emoji } = reactionSchema.parse(req.body);

    const msg = await prisma.message.findUnique({ where: { id: messageId } });
    if (!msg) throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found');
    await verifyActiveMembership(msg.conversationId, userId);

    const existing = await prisma.messageReaction.findUnique({
      where: { messageId_userId_emoji: { messageId, userId, emoji } },
    });

    if (existing) {
      await prisma.messageReaction.delete({ where: { id: existing.id } });
    } else {
      await prisma.messageReaction.create({ data: { messageId, userId, emoji } });
    }

    const updated = await prisma.message.findUniqueOrThrow({
      where: { id: messageId },
      include: messageInclude,
    });
    const dto = formatMessageDTO(updated);
    getSocketServer()?.to(`conv:${msg.conversationId}`).emit('message:updated', dto);
    ok(res, dto);
  } catch (err) {
    next(err);
  }
});
