import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { ok } from '../lib/errors.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  ok(res, {
    status: 'ok',
    service: 'realtime-api',
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/ready', async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    ok(res, {
      status: 'ready',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});
