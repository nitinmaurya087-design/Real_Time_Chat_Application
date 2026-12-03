import type { ConversationDTO, MessageDTO } from '@realtime/contracts';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { isUserOnline } from '../realtime/presence.js';

export function formatMessageDTO(
  m: {
    id: string;
    conversationId: string;
    senderId: string;
    clientMessageId: string;
    type: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'AUDIO' | 'VOICE' | 'SYSTEM';
    body: string | null;
    replyToId: string | null;
    forwardedFromId: string | null;
    sequence: number;
    editedAt: Date | null;
    deletedForEveryoneAt: Date | null;
    createdAt: Date;
    sender?: { username: string; profile?: { displayName: string } | null };
    replyTo?: {
      id: string;
      senderId: string;
      type: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'AUDIO' | 'VOICE' | 'SYSTEM';
      body: string | null;
      sender?: { profile?: { displayName: string } | null };
    } | null;
    attachments?: Array<{
      id: string;
      storageKey: string;
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      durationMs: number | null;
    }>;
    reactions?: Array<{ emoji: string; userId: string; createdAt: Date }>;
    receipts?: Array<{ userId: string; deliveredAt: Date | null; readAt: Date | null }>;
  },
): MessageDTO {
  const isDeleted = Boolean(m.deletedForEveryoneAt);
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    senderUsername: m.sender?.username,
    senderDisplayName: m.sender?.profile?.displayName ?? m.sender?.username,
    clientMessageId: m.clientMessageId,
    type: m.type,
    body: isDeleted ? null : m.body,
    replyToId: m.replyToId,
    replyTo: m.replyTo
      ? {
          id: m.replyTo.id,
          senderId: m.replyTo.senderId,
          senderDisplayName: m.replyTo.sender?.profile?.displayName,
          type: m.replyTo.type,
          body: m.replyTo.body,
        }
      : null,
    forwardedFromId: m.forwardedFromId,
    sequence: m.sequence,
    editedAt: m.editedAt ? m.editedAt.toISOString() : null,
    deletedForEveryoneAt: m.deletedForEveryoneAt ? m.deletedForEveryoneAt.toISOString() : null,
    createdAt: m.createdAt.toISOString(),
    attachments: isDeleted
      ? []
      : (m.attachments ?? []).map((a) => ({
          id: a.id,
          storageKey: a.storageKey,
          originalName: a.originalName,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
          durationMs: a.durationMs,
          url: `/api/v1/media/${a.id}`,
        })),
    reactions: isDeleted
      ? []
      : (m.reactions ?? []).map((r) => ({
          emoji: r.emoji,
          userId: r.userId,
          createdAt: r.createdAt.toISOString(),
        })),
    receipts: (m.receipts ?? []).map((rc) => ({
      userId: rc.userId,
      deliveredAt: rc.deliveredAt ? rc.deliveredAt.toISOString() : null,
      readAt: rc.readAt ? rc.readAt.toISOString() : null,
    })),
  };
}

export const messageInclude = {
  sender: { select: { username: true, profile: { select: { displayName: true } } } },
  replyTo: {
    select: {
      id: true,
      senderId: true,
      type: true,
      body: true,
      sender: { select: { profile: { select: { displayName: true } } } },
    },
  },
  attachments: true,
  reactions: true,
  receipts: true,
} as const;

export async function verifyActiveMembership(conversationId: string, userId: string) {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  if (!member || member.leftAt) {
    throw new AppError(403, 'NOT_A_MEMBER', 'You are not a member of this conversation');
  }
  return member;
}

export async function getFormattedConversation(
  conversationId: string,
  viewerUserId: string,
): Promise<ConversationDTO> {
  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      members: {
        where: { leftAt: null },
        include: {
          user: { include: { profile: true } },
        },
      },
    },
  });

  if (!conv) {
    throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  }

  const viewerMember = conv.members.find((m) => m.userId === viewerUserId);
  if (!viewerMember) {
    throw new AppError(403, 'NOT_A_MEMBER', 'You are not a member of this conversation');
  }

  let lastMessage: MessageDTO | null = null;
  if (conv.lastMessageId) {
    const msg = await prisma.message.findUnique({
      where: { id: conv.lastMessageId },
      include: messageInclude,
    });
    if (msg && !msg.deletedForUserIds.includes(viewerUserId)) {
      lastMessage = formatMessageDTO(msg);
    }
  }

  const unreadCount = Math.max(0, conv.lastSequence - viewerMember.lastReadSequence);

  return {
    id: conv.id,
    type: conv.type,
    title: conv.title,
    description: conv.description,
    avatarKey: conv.avatarKey,
    createdBy: conv.createdBy,
    createdAt: conv.createdAt.toISOString(),
    updatedAt: conv.updatedAt.toISOString(),
    lastMessage,
    unreadCount,
    mutedUntil: viewerMember.mutedUntil ? viewerMember.mutedUntil.toISOString() : null,
    archivedAt: viewerMember.archivedAt ? viewerMember.archivedAt.toISOString() : null,
    pinnedAt: viewerMember.pinnedAt ? viewerMember.pinnedAt.toISOString() : null,
    members: conv.members.map((m) => {
      const hideLastSeen = m.user.profile?.lastSeenVisibility === 'NOBODY';
      return {
        userId: m.userId,
        username: m.user.username,
        displayName: m.user.profile?.displayName ?? m.user.username,
        avatarKey: m.user.profile?.avatarKey ?? null,
        role: m.role,
        joinedAt: m.joinedAt.toISOString(),
        lastReadSequence: m.lastReadSequence,
        online: hideLastSeen ? false : isUserOnline(m.userId),
        lastSeen: hideLastSeen ? null : (m.user.lastSeenAt?.toISOString() ?? null),
      };
    }),
  };
}

export async function getOrCreateDirectConversation(userAId: string, userBId: string) {
  if (userAId === userBId) {
    throw new AppError(400, 'INVALID_TARGET', 'Cannot start a direct conversation with yourself');
  }

  const targetUser = await prisma.user.findUnique({ where: { id: userBId } });
  if (!targetUser || targetUser.status !== 'ACTIVE') {
    throw new AppError(404, 'USER_NOT_FOUND', 'Target user not found');
  }

  const blocked = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: userAId, blockedId: userBId },
        { blockerId: userBId, blockedId: userAId },
      ],
    },
  });
  if (blocked) {
    throw new AppError(403, 'USER_BLOCKED', 'Cannot start conversation with blocked user');
  }

  const [first, second] = [userAId, userBId].sort();
  const directKey = `${first}:${second}`;

  let conv = await prisma.conversation.findUnique({ where: { directKey } });

  if (!conv) {
    conv = await prisma.conversation.create({
      data: {
        type: 'DIRECT',
        directKey,
        createdBy: userAId,
        members: {
          create: [
            { userId: userAId, role: 'MEMBER' },
            { userId: userBId, role: 'MEMBER' },
          ],
        },
      },
    });
  }

  return getFormattedConversation(conv.id, userAId);
}
