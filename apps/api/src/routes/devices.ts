import { Router } from 'express';
import { registerPushTokenSchema } from '@realtime/validators';
import { prisma } from '../lib/prisma.js';
import { AppError, ok } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';

export const devicesRouter = Router();

devicesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const devices = await prisma.device.findMany({
      where: { userId: req.auth!.userId, revokedAt: null },
      orderBy: { lastActiveAt: 'desc' },
    });

    ok(
      res,
      devices.map((d) => ({
        id: d.id,
        deviceName: d.deviceName,
        platform: d.platform,
        hasPushToken: Boolean(d.pushToken),
        lastActiveAt: d.lastActiveAt.toISOString(),
        revokedAt: d.revokedAt ? d.revokedAt.toISOString() : null,
        isCurrent: d.id === req.auth!.deviceId,
      })),
    );
  } catch (err) {
    next(err);
  }
});

devicesRouter.post('/push-token', requireAuth, async (req, res, next) => {
  try {
    const input = registerPushTokenSchema.parse(req.body);
    const targetDeviceId = input.deviceId ?? req.auth!.deviceId;

    const device = await prisma.device.findUnique({ where: { id: targetDeviceId } });
    if (!device || device.userId !== req.auth!.userId) {
      throw new AppError(404, 'DEVICE_NOT_FOUND', 'Device not found');
    }

    await prisma.device.update({
      where: { id: targetDeviceId },
      data: { pushToken: input.pushToken, lastActiveAt: new Date() },
    });

    ok(res, { registered: true, deviceId: targetDeviceId, pushConfigured: false });
  } catch (err) {
    next(err);
  }
});

devicesRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const deviceId = String(req.params.id);
    const device = await prisma.device.findUnique({ where: { id: deviceId } });
    if (!device || device.userId !== req.auth!.userId) {
      throw new AppError(404, 'DEVICE_NOT_FOUND', 'Device not found');
    }

    await prisma.$transaction([
      prisma.device.update({
        where: { id: deviceId },
        data: { revokedAt: new Date() },
      }),
      prisma.session.updateMany({
        where: { deviceId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    ok(res, { revoked: true, deviceId });
  } catch (err) {
    next(err);
  }
});
