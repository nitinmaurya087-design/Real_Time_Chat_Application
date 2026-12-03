import { Router } from 'express';
import {
  addGroupMembersSchema,
  createGroupSchema,
  updateGroupSchema,
  updateMemberRoleSchema,
} from '@realtime/validators';
import { prisma } from '../lib/prisma.js';
import { AppError, ok } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { getSocketServer } from '../realtime/presence.js';
import {
  getFormattedConversation,
  verifyActiveMembership,
} from '../services/conversationService.js';

export const groupsRouter = Router();

groupsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const input = createGroupSchema.parse(req.body);
    const uniqueMembers = Array.from(new Set(input.memberIds.filter((id) => id !== userId)));

    const group = await prisma.conversation.create({
      data: {
        type: 'GROUP',
        title: input.title,
        description: input.description ?? null,
        createdBy: userId,
        members: {
          create: [
            { userId, role: 'OWNER' },
            ...uniqueMembers.map((id) => ({ userId: id, role: 'MEMBER' as const })),
          ],
        },
      },
    });

    const formatted = await getFormattedConversation(group.id, userId);
    const io = getSocketServer();
    if (io) {
      for (const m of formatted.members) {
        io.to(`user:${m.userId}`).emit('conversation:update', formatted);
      }
    }

    ok(res, formatted, 201);
  } catch (err) {
    next(err);
  }
});

groupsRouter.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const groupId = String(req.params.id);
    const userId = req.auth!.userId;
    const input = updateGroupSchema.parse(req.body);

    const member = await verifyActiveMembership(groupId, userId);
    if (member.role === 'MEMBER') {
      throw new AppError(403, 'FORBIDDEN', 'Only group admins can update group info');
    }

    await prisma.conversation.update({
      where: { id: groupId },
      data: input,
    });

    const formatted = await getFormattedConversation(groupId, userId);
    getSocketServer()?.to(`conv:${groupId}`).emit('conversation:update', formatted);
    ok(res, formatted);
  } catch (err) {
    next(err);
  }
});

groupsRouter.post('/:id/members', requireAuth, async (req, res, next) => {
  try {
    const groupId = String(req.params.id);
    const userId = req.auth!.userId;
    const { memberIds } = addGroupMembersSchema.parse(req.body);

    const member = await verifyActiveMembership(groupId, userId);
    if (member.role === 'MEMBER') {
      throw new AppError(403, 'FORBIDDEN', 'Only group admins can add members');
    }

    for (const targetId of memberIds) {
      await prisma.conversationMember.upsert({
        where: { conversationId_userId: { conversationId: groupId, userId: targetId } },
        update: { leftAt: null },
        create: { conversationId: groupId, userId: targetId, role: 'MEMBER' },
      });
    }

    const formatted = await getFormattedConversation(groupId, userId);
    getSocketServer()?.to(`conv:${groupId}`).emit('conversation:update', formatted);
    ok(res, formatted);
  } catch (err) {
    next(err);
  }
});

groupsRouter.patch('/:id/members/:userId', requireAuth, async (req, res, next) => {
  try {
    const groupId = String(req.params.id);
    const targetUserId = String(req.params.userId);
    const actorId = req.auth!.userId;
    const { role } = updateMemberRoleSchema.parse(req.body);

    const actor = await verifyActiveMembership(groupId, actorId);
    if (actor.role !== 'OWNER' && actor.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'Only admins can change member roles');
    }

    await prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId: groupId, userId: targetUserId } },
      data: { role },
    });

    const formatted = await getFormattedConversation(groupId, actorId);
    getSocketServer()?.to(`conv:${groupId}`).emit('conversation:update', formatted);
    ok(res, formatted);
  } catch (err) {
    next(err);
  }
});

groupsRouter.delete('/:id/members/:userId', requireAuth, async (req, res, next) => {
  try {
    const groupId = String(req.params.id);
    const targetUserId = String(req.params.userId);
    const actorId = req.auth!.userId;

    const actor = await verifyActiveMembership(groupId, actorId);
    if (actorId !== targetUserId && actor.role === 'MEMBER') {
      throw new AppError(403, 'FORBIDDEN', 'Only admins can remove other members');
    }

    await prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId: groupId, userId: targetUserId } },
      data: { leftAt: new Date() },
    });

    ok(res, { removed: true });
  } catch (err) {
    next(err);
  }
});
