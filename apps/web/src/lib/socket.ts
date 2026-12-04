import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@realtime/contracts';

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || (import.meta.env.PROD ? '' : 'http://localhost:4000');

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function createRealtimeSocket(accessToken: string): RealtimeSocket {
  if (!SOCKET_URL) {
    throw new Error('VITE_SOCKET_URL is not configured for production');
  }
  return io(SOCKET_URL, {
    auth: { token: accessToken },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });
}
