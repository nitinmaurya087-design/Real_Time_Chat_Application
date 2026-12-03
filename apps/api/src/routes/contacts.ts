import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError, ok } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';

export const contactsRouter = Router();

contactsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const contacts = await prisma.contact.findMany({
      where: { ownerUserId: req.auth!.userId },
      include: {
        contact: {
          include: { profile: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    ok(
      res,
      contacts.map((c) => ({
        userId: c.contact.id,
        username: c.contact.username,
        displayName: c.nickname ?? c.contact.profile?.displayName ?? c.contact.username,
        avatarKey: c.contact.profile?.avatarKey ?? null,
        bio: c.contact.profile?.bio ?? null,
        createdAt: c.createdAt.toISOString(),
      })),
    );
  } catch (err) {
    next(err);
  }
});

contactsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const { contactUserId, nickname } = z
      .object({ contactUserId: z.string().uuid(), nickname: z.string().trim().max(64).optional() })
      .parse(req.body);

    if (contactUserId === req.auth!.userId) {
      throw new AppError(400, 'INVALID_CONTACT', 'Cannot add yourself as a contact');
    }

    const target = await prisma.user.findUnique({ where: { id: contactUserId } });
    if (!target || target.status !== 'ACTIVE') {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const contact = await prisma.contact.upsert({
      where: {
        ownerUserId_contactUserId: {
          ownerUserId: req.auth!.userId,
          contactUserId,
        },
      },
      update: { nickname },
      create: {
        ownerUserId: req.auth!.userId,
        contactUserId,
        nickname,
      },
    });

    ok(res, contact, 201);
  } catch (err) {
    next(err);
  }
});

contactsRouter.delete('/:userId', requireAuth, async (req, res, next) => {
  try {
    await prisma.contact.deleteMany({
      where: { ownerUserId: req.auth!.userId, contactUserId: String(req.params.userId) },
    });
    ok(res, { removed: true });
  } catch (err) {
    next(err);
  }
});
