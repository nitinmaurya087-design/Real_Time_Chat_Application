import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env, getAllowedOrigins } from './config/env.js';
import { errorHandler } from './lib/errors.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { usersRouter } from './routes/users.js';
import { contactsRouter } from './routes/contacts.js';
import { safetyRouter } from './routes/safety.js';
import { devicesRouter } from './routes/devices.js';
import { conversationsRouter } from './routes/conversations.js';
import { messagesRouter } from './routes/messages.js';
import { groupsRouter } from './routes/groups.js';
import { mediaRouter } from './routes/media.js';
import {
  adminRouter,
  callsRouter,
  notificationsRouter,
  statusesRouter,
} from './routes/extras.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  const allowedOrigins = getAllowedOrigins();

  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        service: 'realtime-api',
        status: 'ok',
        version: 'v1',
        health: '/health',
        ready: '/api/v1/ready',
      },
    });
  });

  app.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        service: 'realtime-api',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) {
          cb(null, true);
        } else {
          cb(new Error('CORS origin not allowed'));
        }
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  if (env.NODE_ENV !== 'test') {
    app.use(
      '/api/v1/auth',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 100,
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
    app.use(
      '/api/v1/media',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 120,
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
    app.use(
      '/api/v1/conversations',
      rateLimit({
        windowMs: 60 * 1000,
        max: 180,
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
  }

  const v1 = express.Router();
  v1.use('/', healthRouter);
  v1.use('/auth', authRouter);
  v1.use('/users', usersRouter);
  v1.use('/contacts', contactsRouter);
  v1.use('/', safetyRouter);
  v1.use('/devices', devicesRouter);
  v1.use('/conversations', conversationsRouter);
  v1.use('/messages', messagesRouter);
  v1.use('/groups', groupsRouter);
  v1.use('/media', mediaRouter);
  v1.use('/notifications', notificationsRouter);
  v1.use('/statuses', statusesRouter);
  v1.use('/calls', callsRouter);
  v1.use('/admin', adminRouter);

  app.use('/api/v1', v1);
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Route ${req.method} ${req.path} not found`,
      },
    });
  });
  app.use(errorHandler);

  return app;
}
