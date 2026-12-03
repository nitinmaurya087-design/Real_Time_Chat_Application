import { Router } from 'express';
import { updateProfileSchema } from '@realtime/validators';
import { prisma } from '../lib/prisma.js';
import { AppError, ok } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { isUserOnline } from '../realtime/presence.js';

export const usersRouter = Router();

function applyPrivacy<T>(
  visibility: 'EVERYONE' | 'CONTACTS' | 'NOBODY',
  isContact: boolean,
  value: T,
): T | null {
  if (visibility === 'EVERYONE') return value;
  if (visibility === 'CONTACTS' && isContact) return value;
  return null;
}

usersRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      include: { profile: true },
    });
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');

    ok(res, {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      status: user.status,
      emailVerified: Boolean(user.emailVerifiedAt),
      profile: user.profile,
    });
  } catch (err) {
    next(err);
  }
});

usersRouter.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const input = updateProfileSchema.parse(req.body);
    const profile = await prisma.userProfile.update({
      where: { userId: req.auth!.userId },
      data: input,
    });
    ok(res, profile);
  } catch (err) {
    next(err);
  }
});

usersRouter.get('/search', requireAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);

    if (!q) {
      return ok(res, { users: [] });
    }

    const myId = req.auth!.userId;
    const blocks = await prisma.block.findMany({
      where: { OR: [{ blockerId: myId }, { blockedId: myId }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedIds = new Set(
      blocks.map((b) => (b.blockerId === myId ? b.blockedId : b.blockerId)),
    );

    const contacts = await prisma.contact.findMany({
      where: { ownerUserId: myId },
      select: { contactUserId: true },
    });
    const contactSet = new Set(contacts.map((c) => c.contactUserId));

    const users = await prisma.user.findMany({
      where: {
        id: { notIn: [myId, ...Array.from(blockedIds)] },
        status: 'ACTIVE',
        OR: [
          { username: { contains: q.toLowerCase(), mode: 'insensitive' } },
          { profile: { displayName: { contains: q, mode: 'insensitive' } } },
        ],
      },
      take: limit,
      include: { profile: true },
    });

    const formatted = users.map((u) => {
      const isContact = contactSet.has(u.id);
      const p = u.profile;
      const online = isUserOnline(u.id);
      return {
        id: u.id,
        username: u.username,
        displayName: p?.displayName ?? u.username,
        avatarKey: p ? applyPrivacy(p.avatarVisibility, isContact, p.avatarKey) : null,
        bio: p ? applyPrivacy(p.aboutVisibility, isContact, p.bio) : null,
        online: p?.lastSeenVisibility === 'NOBODY' ? false : online,
        lastSeen:
          p && applyPrivacy(p.lastSeenVisibility, isContact, u.lastSeenAt?.toISOString() ?? null),
      };
    });

    ok(res, { users: formatted });
  } catch (err) {
    next(err);
  }
});

usersRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const myId = req.auth!.userId;
    const targetId = String(req.params.id);

    const blocked = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: myId, blockedId: targetId },
          { blockerId: targetId, blockedId: myId },
        ],
      },
    });

    if (blocked) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const user = await prisma.user.findUnique({
      where: { id: targetId },
      include: { profile: true },
    });
    if (!user || user.status !== 'ACTIVE') {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const isContact = Boolean(
      await prisma.contact.findUnique({
        where: { ownerUserId_contactUserId: { ownerUserId: myId, contactUserId: targetId } },
      }),
    );

    const p = user.profile;
    ok(res, {
      id: user.id,
      username: user.username,
      displayName: p?.displayName ?? user.username,
      avatarKey: p ? applyPrivacy(p.avatarVisibility, isContact, p.avatarKey) : null,
      bio: p ? applyPrivacy(p.aboutVisibility, isContact, p.bio) : null,
      online: p?.lastSeenVisibility === 'NOBODY' ? false : isUserOnline(user.id),
      lastSeen:
        p && applyPrivacy(p.lastSeenVisibility, isContact, user.lastSeenAt?.toISOString() ?? null),
    });
  } catch (err) {
    next(err);
  }
});
