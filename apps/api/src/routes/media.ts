import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../lib/prisma.js';
import { AppError, ok } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { storageProvider } from '../lib/adapters.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'application/pdf',
  'text/plain',
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
  'audio/webm',
  'audio/wav',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', `MIME type ${file.mimetype} is not allowed`));
      return;
    }
    cb(null, true);
  },
});

export const mediaRouter = Router();

mediaRouter.post('/upload', requireAuth, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError(400, 'FILE_REQUIRED', 'No file uploaded');
    }

    const ext = path.extname(req.file.originalname) || '.bin';
    const { storageKey, checksum } = await storageProvider.saveObject(req.file.buffer, ext);
    const durationMs = req.body?.durationMs ? Number(req.body.durationMs) : null;

    const attachment = await prisma.attachment.create({
      data: {
        ownerId: req.auth!.userId,
        storageKey,
        originalName: req.file.originalname.slice(0, 200),
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        checksum,
        durationMs: Number.isFinite(durationMs) ? durationMs : null,
      },
    });

    ok(
      res,
      {
        id: attachment.id,
        storageKey: attachment.storageKey,
        originalName: attachment.originalName,
        mimeType: attachment.mimeType,
        sizeBytes: attachment.sizeBytes,
        durationMs: attachment.durationMs,
        url: `/api/v1/media/${attachment.id}`,
      },
      201,
    );
  } catch (err) {
    next(err);
  }
});

mediaRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const attachmentId = String(req.params.id);
    const userId = req.auth!.userId;

    const attachment = await prisma.attachment.findUnique({
      where: { id: attachmentId },
      include: { message: true },
    });

    if (!attachment) {
      throw new AppError(404, 'MEDIA_NOT_FOUND', 'Attachment not found');
    }

    // Authorize: owner OR active member of the conversation containing the message
    if (attachment.ownerId !== userId) {
      if (!attachment.message) {
        throw new AppError(403, 'FORBIDDEN', 'Not authorized to access this file');
      }
      const member = await prisma.conversationMember.findUnique({
        where: {
          conversationId_userId: {
            conversationId: attachment.message.conversationId,
            userId,
          },
        },
      });
      if (!member || member.leftAt) {
        throw new AppError(403, 'FORBIDDEN', 'Not authorized to access this file');
      }
    }

    const buffer = await storageProvider.readObject(attachment.storageKey);
    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(attachment.originalName)}"`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});
