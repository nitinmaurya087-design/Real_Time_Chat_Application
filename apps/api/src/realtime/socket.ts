import type http from 'node:http';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@realtime/contracts';
import { socketSendMessageSchema } from '@realtime/validators';
import { z } from 'zod';
import { env } from '../config/env.js';
import { verifyAccessToken } from '../lib/security.js';
import { prisma } from '../lib/prisma.js';
import {
  addUserSocket,
  removeUserSocket,
  setSocketServer,
} from './presence.js';
import {
  formatMessageDTO,
  getFormattedConversation,
  messageInclude,
  verifyActiveMembership,
} from '../services/conversationService.js';
import {
  markConversationRead,
  markMessageDelivered,
  persistAndBroadcastMessage,
} from '../services/messageService.js';

export function attachSocketGateway(httpServer: http.Server) {
  const allowedOrigins = env.WEB_ORIGIN.split(',').map((s) => s.trim());

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 10000,
  });

  setSocketServer(io);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) {
        return next(new Error('UNAUTHORIZED'));
      }

      const payload = verifyAccessToken(token);
      const session = await prisma.session.findUnique({
        where: { id: payload.sessionId },
        include: { user: { select: { status: true } } },
      });

      if (!session || session.revokedAt || session.expiresAt < new Date() || session.user.status !== 'ACTIVE') {
        return next(new Error('SESSION_REVOKED'));
      }

      socket.data.userId = payload.sub;
      socket.data.deviceId = payload.deviceId;
      socket.data.sessionId = payload.sessionId;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    const deviceId = socket.data.deviceId as string;

    const initConnection = async () => {
      await socket.join(`user:${userId}`);

      const memberships = await prisma.conversationMember.findMany({
        where: { userId, leftAt: null },
        select: { conversationId: true },
      });
      for (const m of memberships) {
        await socket.join(`conv:${m.conversationId}`);
      }

      const becameOnline = addUserSocket(userId, socket.id);
      if (becameOnline) {
        await prisma.user.update({
          where: { id: userId },
          data: { lastSeenAt: new Date() },
        }).catch(() => undefined);

        const profile = await prisma.userProfile.findUnique({
          where: { userId },
          select: { lastSeenVisibility: true },
        });
        if (profile?.lastSeenVisibility !== 'NOBODY') {
          io.emit('presence:update', {
            userId,
            online: true,
            lastSeen: new Date().toISOString(),
          });
        }
      }
    };

    const readyPromise = initConnection();

    socket.on('conversation:join', async (raw) => {
      try {
        const { conversationId } = z.object({ conversationId: z.string().uuid() }).parse(raw);
        await verifyActiveMembership(conversationId, userId);
        await socket.join(`conv:${conversationId}`);
      } catch (err) {
        socket.emit('error', {
          code: 'JOIN_REJECTED',
          message: err instanceof Error ? err.message : 'Cannot join conversation',
        });
      }
    });

    socket.on('message:send', async (raw) => {
      try {
        const payload = socketSendMessageSchema.parse(raw);
        const { message } = await persistAndBroadcastMessage(userId, payload);
        socket.emit('message:ack', {
          clientMessageId: message.clientMessageId,
          messageId: message.id,
          conversationId: message.conversationId,
          sequence: message.sequence,
          createdAt: message.createdAt,
        });
      } catch (err) {
        socket.emit('error', {
          code: 'MESSAGE_SEND_FAILED',
          message: err instanceof Error ? err.message : 'Failed to send message',
        });
      }
    });

    socket.on('receipt:delivered', async (raw) => {
      try {
        const { conversationId, messageId } = z
          .object({ conversationId: z.string().uuid(), messageId: z.string().uuid() })
          .parse(raw);
        await markMessageDelivered(conversationId, messageId, userId, deviceId);
      } catch {
        // Ignore invalid receipt
      }
    });

    socket.on('receipt:read', async (raw) => {
      try {
        const { conversationId, upToSequence } = z
          .object({ conversationId: z.string().uuid(), upToSequence: z.number().int().positive() })
          .parse(raw);
        await markConversationRead(conversationId, upToSequence, userId, deviceId);
      } catch {
        // Ignore invalid read receipt
      }
    });

    socket.on('typing:start', async (raw) => {
      try {
        const { conversationId } = z.object({ conversationId: z.string().uuid() }).parse(raw);
        await verifyActiveMembership(conversationId, userId);
        socket.to(`conv:${conversationId}`).emit('typing:update', {
          conversationId,
          userId,
          isTyping: true,
        });
      } catch {
        // Ignore unauthorized typing
      }
    });

    socket.on('typing:stop', async (raw) => {
      try {
        const { conversationId } = z.object({ conversationId: z.string().uuid() }).parse(raw);
        await verifyActiveMembership(conversationId, userId);
        socket.to(`conv:${conversationId}`).emit('typing:update', {
          conversationId,
          userId,
          isTyping: false,
        });
      } catch {
        // Ignore
      }
    });

    socket.on('sync:request', async (raw) => {
      try {
        const { cursors } = z
          .object({ cursors: z.record(z.string(), z.number().int().nonnegative()) })
          .parse(raw);

        const activeMemberships = await prisma.conversationMember.findMany({
          where: { userId, leftAt: null },
          select: { conversationId: true },
        });

        const conversations = await Promise.all(
          activeMemberships.map((m) => getFormattedConversation(m.conversationId, userId)),
        );

        const messagesByConversation: Record<string, ReturnType<typeof formatMessageDTO>[]> = {};
        for (const m of activeMemberships) {
          const lastSeq = cursors[m.conversationId] ?? 0;
          const missed = await prisma.message.findMany({
            where: {
              conversationId: m.conversationId,
              sequence: { gt: lastSeq },
              NOT: { deletedForUserIds: { has: userId } },
            },
            orderBy: { sequence: 'asc' },
            take: 100,
            include: messageInclude,
          });
          if (missed.length > 0) {
            messagesByConversation[m.conversationId] = missed.map(formatMessageDTO);
          }
        }

        socket.emit('sync:result', {
          conversations,
          messagesByConversation,
        });
      } catch (err) {
        socket.emit('error', {
          code: 'SYNC_FAILED',
          message: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    });

    socket.on('presence:heartbeat', async () => {
      await prisma.device
        .update({ where: { id: deviceId }, data: { lastActiveAt: new Date() } })
        .catch(() => undefined);
    });

    socket.on('call:signal', async (raw) => {
      try {
        const { conversationId, targetUserId, callId, callType, signalType, payload } = z
          .object({
            conversationId: z.string().uuid(),
            targetUserId: z.string().uuid().optional(),
            callId: z.string().uuid(),
            callType: z.enum(['VOICE', 'VIDEO']),
            signalType: z.enum([
              'OFFER',
              'ANSWER',
              'ICE_CANDIDATE',
              'RINGING',
              'ACCEPT',
              'REJECT',
              'END',
            ]),
            payload: z.unknown().optional(),
          })
          .parse(raw);

        await verifyActiveMembership(conversationId, userId);

        const outbound = {
          callId,
          conversationId,
          fromUserId: userId,
          callType,
          signalType,
          payload,
        };

        if (targetUserId) {
          io.to(`user:${targetUserId}`).emit('call:signal', outbound);
        } else {
          socket.to(`conv:${conversationId}`).emit('call:signal', outbound);
        }
      } catch {
        // Ignore invalid call signal
      }
    });

    socket.on('disconnect', async () => {
      await readyPromise.catch(() => undefined);
      const becameOffline = removeUserSocket(userId, socket.id);
      if (becameOffline) {
        const now = new Date();
        await prisma.user
          .update({ where: { id: userId }, data: { lastSeenAt: now } })
          .catch(() => undefined);

        const profile = await prisma.userProfile.findUnique({
          where: { userId },
          select: { lastSeenVisibility: true },
        });
        if (profile?.lastSeenVisibility !== 'NOBODY') {
          io.emit('presence:update', {
            userId,
            online: false,
            lastSeen: now.toISOString(),
          });
        }
      }
    });
  });

  return io;
}
