import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@realtime/contracts';

const activeSocketsByUser = new Map<string, Set<string>>();
let ioInstance: Server<ClientToServerEvents, ServerToClientEvents> | null = null;

export function setSocketServer(io: Server<ClientToServerEvents, ServerToClientEvents>) {
  ioInstance = io;
}

export function getSocketServer() {
  return ioInstance;
}

export function addUserSocket(userId: string, socketId: string): boolean {
  let set = activeSocketsByUser.get(userId);
  const wasOffline = !set || set.size === 0;
  if (!set) {
    set = new Set();
    activeSocketsByUser.set(userId, set);
  }
  set.add(socketId);
  return wasOffline;
}

export function removeUserSocket(userId: string, socketId: string): boolean {
  const set = activeSocketsByUser.get(userId);
  if (!set) return false;
  set.delete(socketId);
  if (set.size === 0) {
    activeSocketsByUser.delete(userId);
    return true;
  }
  return false;
}

export function isUserOnline(userId: string): boolean {
  const set = activeSocketsByUser.get(userId);
  return Boolean(set && set.size > 0);
}
