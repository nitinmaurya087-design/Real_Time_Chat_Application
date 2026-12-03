import type { MessageDTO, SocketMessageSendPayload } from '@realtime/contracts';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { getSocketServer } from '../realtime/presence.js';
import {
  formatMessageDTO,
  messageInclude,
  verifyActiveMembership,
} from './conversationService.js';

export async function persistAndBroadcastMessage(
  senderId: string,
  payload: SocketMessageSendPayload,
): Promise<{ message: MessageDTO; deduplicated: boolean }> {
  await verifyActiveMembership(payload.conversationId, senderId);

  const conv = await prisma.conversation.findUnique({
    where: { id: payload.conversationId },
    include: { members: { where: { leftAt: null } } },
  });
  if (!conv) {
    throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  }

  // Check block rules in direct conversations
  if (conv.type === 'DIRECT') {
    const otherMember = conv.members.find((m) => m.userId !== senderId);
    if (otherMember) {
      const blocked = await prisma.block.findFirst({
        where: {
          OR: [
            { blockerId: senderId, blockedId: otherMember.userId },
            { blockerId: otherMember.userId, blockedId: senderId },
          ],
        },
      });
      if (blocked) {
        throw new AppError(403, 'USER_BLOCKED', 'Messaging is blocked between these users');
      }
    }
  }

  // Idempotency check
  const existing = await prisma.message.findUnique({
    where: {
      conversationId_senderId_clientMessageId: {
        conversationId: payload.conversationId,
        senderId,
        clientMessageId: payload.clientMessageId,
      },
    },
    include: messageInclude,
  });

  if (existing) {
    return { message: formatMessageDTO(existing), deduplicated: true };
  }

  const created = await prisma.$transaction(async (tx) => {
    const updatedConv = await tx.conversation.update({
      where: { id: payload.conversationId },
      data: { lastSequence: { increment: 1 } },
      select: { lastSequence: true },
    });

    const msg = await tx.message.create({
      data: {
        conversationId: payload.conversationId,
        senderId,
        clientMessageId: payload.clientMessageId,
        type: payload.type,
        body: payload.body ?? null,
        replyToId: payload.replyToId ?? null,
        forwardedFromId: payload.forwardedFromId ?? null,
        sequence: updatedConv.lastSequence,
      },
    });

    if (payload.attachmentIds && payload.attachmentIds.length > 0) {
      await tx.attachment.updateMany({
        where: {
          id: { in: payload.attachmentIds },
          ownerId: senderId,
        },
        data: { messageId: msg.id },
      });
    }

    await tx.conversation.update({
      where: { id: payload.conversationId },
      data: { lastMessageId: msg.id },
    });

    await tx.conversationMember.update({
      where: {
        conversationId_userId: {
          conversationId: payload.conversationId,
          userId: senderId,
        },
      },
      data: { lastReadSequence: updatedConv.lastSequence },
    });

    // Create in-app notifications for other active members who haven't muted
    const now = new Date();
    const recipients = conv.members.filter(
      (m) => m.userId !== senderId && (!m.mutedUntil || m.mutedUntil < now),
    );
    if (recipients.length > 0) {
      await tx.notification.createMany({
        data: recipients.map((r) => ({
          userId: r.userId,
          type: 'NEW_MESSAGE',
          title: conv.type === 'GROUP' ? (conv.title ?? 'Group message') : 'New message',
          body: 'You received a new message',
          metadata: { conversationId: conv.id, messageId: msg.id },
        })),
      });
    }

    return tx.message.findUniqueOrThrow({
      where: { id: msg.id },
      include: messageInclude,
    });
  });

  const dto = formatMessageDTO(created);

  const io = getSocketServer();
  if (io) {
    for (const member of conv.members) {
      io.to(`user:${member.userId}`).emit('message:new', dto);
    }
  }

  return { message: dto, deduplicated: false };
}

export async function markMessageDelivered(
  conversationId: string,
  messageId: string,
  userId: string,
  deviceId?: string,
) {
  await verifyActiveMembership(conversationId, userId);

  const msg = await prisma.message.findUnique({ where: { id: messageId } });
  if (!msg || msg.conversationId !== conversationId || msg.senderId === userId) {
    return null;
  }

  const now = new Date();
  const receipt = await prisma.messageReceipt.upsert({
    where: { messageId_userId: { messageId, userId } },
    update: {},
    create: {
      messageId,
      userId,
      deviceId: deviceId ?? null,
      deliveredAt: now,
    },
  });

  const io = getSocketServer();
  if (io) {
    io.to(`user:${msg.senderId}`).emit('receipt:update', {
      conversationId,
      messageId,
      userId,
      status: 'DELIVERED',
      timestamp: (receipt.deliveredAt ?? now).toISOString(),
    });
  }

  return receipt;
}

export async function markConversationRead(
  conversationId: string,
  upToSequence: number,
  userId: string,
  deviceId?: string,
) {
  const member = await verifyActiveMembership(conversationId, userId);
  const now = new Date();

  const userProfile = await prisma.userProfile.findUnique({
    where: { userId },
    select: { readReceiptsEnabled: true },
  });
  const sendReceipts = userProfile?.readReceiptsEnabled ?? true;

  if (upToSequence > member.lastReadSequence) {
    await prisma.conversationMember.update({
      where: { id: member.id },
      data: { lastReadSequence: upToSequence },
    });
  }

  const unreadMessages = await prisma.message.findMany({
    where: {
      conversationId,
      senderId: { not: userId },
      sequence: { lte: upToSequence },
    },
    select: { id: true, senderId: true },
  });

  if (sendReceipts && unreadMessages.length > 0) {
    const senderIds = new Set<string>();
    for (const m of unreadMessages) {
      senderIds.add(m.senderId);
      await prisma.messageReceipt.upsert({
        where: { messageId_userId: { messageId: m.id, userId } },
        update: { readAt: now, deliveredAt: now },
        create: {
          messageId: m.id,
          userId,
          deviceId: deviceId ?? null,
          deliveredAt: now,
          readAt: now,
        },
      });
    }

    const io = getSocketServer();
    if (io) {
      for (const senderId of senderIds) {
        io.to(`user:${senderId}`).emit('receipt:update', {
          conversationId,
          upToSequence,
          userId,
          status: 'READ',
          timestamp: now.toISOString(),
        });
      }
      // Also sync read state to the user's own other devices!
      io.to(`user:${userId}`).emit('receipt:update', {
        conversationId,
        upToSequence,
        userId,
        status: 'READ',
        timestamp: now.toISOString(),
      });
    }
  }
}
