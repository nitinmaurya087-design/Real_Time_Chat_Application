import http from 'node:http';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { attachSocketGateway } from './realtime/socket.js';

const app = createApp();
const server = http.createServer(app);
attachSocketGateway(server);

server.listen(env.PORT, () => {
  console.log(`🚀 REALTIME API + Socket.IO listening on http://localhost:${env.PORT}`);
});
