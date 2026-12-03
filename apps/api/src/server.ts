import http from 'node:http';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { attachSocketGateway } from './realtime/socket.js';
import { prisma } from './lib/prisma.js';

const app = createApp();
const server = http.createServer(app);
const io = attachSocketGateway(server);

server.listen(env.PORT, '0.0.0.0', () => {
  console.log(`🚀 REALTIME API + Socket.IO listening on http://0.0.0.0:${env.PORT}`);
});

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down gracefully...`);

  io.close(() => {
    server.close(async () => {
      await prisma.$disconnect().catch(() => undefined);
      process.exit(0);
    });
  });

  setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
