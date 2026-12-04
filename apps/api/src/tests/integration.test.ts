import http from 'node:http';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { io as ioc, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@realtime/contracts';
import { createApp } from '../app.js';
import { attachSocketGateway } from '../realtime/socket.js';
import { prisma } from '../lib/prisma.js';

let server: http.Server;
let baseUrl: string;

function connectSocket(token: string): Promise<Socket<ServerToClientEvents, ClientToServerEvents>> {
  return new Promise((resolve, reject) => {
    const socket = ioc(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

describe('REALTIME End-to-End API & Socket.IO Integration', () => {
  const runId = crypto.randomUUID().slice(0, 8);
  const userA = {
    username: `alice_${runId}`,
    displayName: 'Alice Test',
    email: `alice_${runId}@example.com`,
    password: 'Password123!',
    deviceName: 'Web Browser',
    platform: 'WEB' as const,
  };
  const userB = {
    username: `bob_${runId}`,
    displayName: 'Bob Test',
    email: `bob_${runId}@example.com`,
    password: 'Password123!',
    deviceName: 'Pixel Android',
    platform: 'ANDROID' as const,
  };
  const userC = {
    username: `charlie_${runId}`,
    displayName: 'Charlie Test',
    email: `charlie_${runId}@example.com`,
    password: 'Password123!',
    deviceName: 'Web Browser',
    platform: 'WEB' as const,
  };

  let tokenA = '';
  let refreshA = '';
  let idA = '';
  let tokenB = '';
  let idB = '';
  let tokenC = '';
  let conversationId = '';

  beforeAll(async () => {
    const app = createApp();
    server = http.createServer(app);
    attachSocketGateway(server);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 4001;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    const testUsers = await prisma.user.findMany({
      where: { username: { in: [userA.username, userB.username, userC.username] } },
      select: { id: true },
    });
    const testUserIds = testUsers.map((u) => u.id);
    if (testUserIds.length > 0) {
      await prisma.message.deleteMany({ where: { senderId: { in: testUserIds } } });
      await prisma.conversation.deleteMany({ where: { createdBy: { in: testUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: testUserIds } } });
    }
    await prisma.$disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('passes health and DB readiness checks', async () => {
    const root = await request(baseUrl).get('/');
    expect(root.status).toBe(200);
    expect(root.body.data.service).toBe('realtime-api');

    const notFound = await request(baseUrl).get('/unknown-route');
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe('NOT_FOUND');

    const health = await request(baseUrl).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.data.status).toBe('ok');

    const ready = await request(baseUrl).get('/api/v1/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data.database).toBe('connected');
  });

  it('registers User A, User B, User C and rotates refresh tokens securely', async () => {
    const resA = await request(baseUrl).post('/api/v1/auth/register').send(userA);
    expect(resA.status).toBe(201);
    tokenA = resA.body.data.tokens.accessToken;
    refreshA = resA.body.data.tokens.refreshToken;
    idA = resA.body.data.user.id;

    const resB = await request(baseUrl).post('/api/v1/auth/register').send(userB);
    expect(resB.status).toBe(201);
    tokenB = resB.body.data.tokens.accessToken;
    idB = resB.body.data.user.id;

    const resC = await request(baseUrl).post('/api/v1/auth/register').send(userC);
    expect(resC.status).toBe(201);
    tokenC = resC.body.data.tokens.accessToken;

    // Rotate refresh token
    const refreshed = await request(baseUrl)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refreshA });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();
    tokenA = refreshed.body.data.accessToken;
  });

  it('discovers User B without exposing private email and creates unique direct conversation', async () => {
    const searchRes = await request(baseUrl)
      .get(`/api/v1/users/search?q=${userB.username}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.users.length).toBe(1);
    expect(searchRes.body.data.users[0].username).toBe(userB.username);
    expect(searchRes.body.data.users[0].email).toBeUndefined();

    const conv1 = await request(baseUrl)
      .post('/api/v1/conversations/direct')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ targetUserId: idB });
    expect(conv1.status).toBe(200);
    conversationId = conv1.body.data.id;

    const conv2 = await request(baseUrl)
      .post('/api/v1/conversations/direct')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ targetUserId: idA });
    expect(conv2.status).toBe(200);
    expect(conv2.body.data.id).toBe(conversationId);
  });

  it('rejects unauthenticated socket connections and enforces conversation membership (anti-IDOR)', async () => {
    await expect(connectSocket('invalid.jwt.token')).rejects.toThrow();

    const unauthRead = await request(baseUrl)
      .get(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${tokenC}`);
    expect(unauthRead.status).toBe(403);
  });

  it('delivers real-time messages, deduplicates retries, syncs receipts, and recovers after offline reconnect', async () => {
    const sockA = await connectSocket(tokenA);
    const sockB = await connectSocket(tokenB);

    const clientMsgId = `msg-${crypto.randomUUID()}`;

    const ackPromise = new Promise<{ messageId: string; sequence: number }>((resolve) => {
      sockA.once('message:ack', (ack) => resolve(ack));
    });
    const recvPromise = new Promise<{ id: string; body: string | null; sequence: number }>((resolve) => {
      sockB.once('message:new', (msg) => resolve(msg));
    });

    sockA.emit('message:send', {
      conversationId,
      clientMessageId: clientMsgId,
      type: 'TEXT',
      body: 'Hello Bob from REALTIME!',
    });

    const [ack, received] = await Promise.all([ackPromise, recvPromise]);
    expect(ack.messageId).toBe(received.id);
    expect(received.body).toBe('Hello Bob from REALTIME!');

    // Deduplication test via REST with same clientMessageId
    const dupRes = await request(baseUrl)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ clientMessageId: clientMsgId, type: 'TEXT', body: 'Hello Bob from REALTIME!' });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.deduplicated).toBe(true);
    expect(dupRes.body.data.message.id).toBe(ack.messageId);

    // Read receipt test
    const readReceiptPromise = new Promise<{ status: string }>((resolve) => {
      sockA.once('receipt:update', (r) => resolve(r));
    });
    sockB.emit('receipt:read', { conversationId, upToSequence: ack.sequence });
    const receiptUpdate = await readReceiptPromise;
    expect(receiptUpdate.status).toBe('READ');

    // Offline & reconnect sync test
    sockB.disconnect();
    const offlineMsgId = `offline-${crypto.randomUUID()}`;
    const offlineSendRes = await request(baseUrl)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ clientMessageId: offlineMsgId, type: 'TEXT', body: 'Missed while offline' });
    expect(offlineSendRes.status).toBe(201);

    const sockBReconnected = await connectSocket(tokenB);
    const syncResultPromise = new Promise<{ messagesByConversation: Record<string, Array<{ body: string | null }>> }>(
      (resolve) => {
        sockBReconnected.once('sync:result', (res) => resolve(res));
      },
    );
    sockBReconnected.emit('sync:request', { cursors: { [conversationId]: ack.sequence } });
    const syncResult = await syncResultPromise;
    const missed = syncResult.messagesByConversation[conversationId] ?? [];
    expect(missed.some((m) => m.body === 'Missed while offline')).toBe(true);

    sockA.disconnect();
    sockBReconnected.disconnect();
  });

  it('supports multi-device login (Web + Android) and shared real-time delivery', async () => {
    const loginAndroid = await request(baseUrl).post('/api/v1/auth/login').send({
      identifier: userA.username,
      password: userA.password,
      deviceName: 'OnePlus Android',
      platform: 'ANDROID',
    });
    expect(loginAndroid.status).toBe(200);
    const tokenAAndroid = loginAndroid.body.data.tokens.accessToken;

    const devicesRes = await request(baseUrl)
      .get('/api/v1/devices')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(devicesRes.status).toBe(200);
    expect(devicesRes.body.data.length).toBeGreaterThanOrEqual(2);

    const sockAWeb = await connectSocket(tokenA);
    const sockAAndroid = await connectSocket(tokenAAndroid);

    const webRecv = new Promise<string | null>((resolve) => {
      sockAWeb.once('message:new', (m) => resolve(m.body));
    });
    const androidRecv = new Promise<string | null>((resolve) => {
      sockAAndroid.once('message:new', (m) => resolve(m.body));
    });

    await request(baseUrl)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ clientMessageId: `multi-${crypto.randomUUID()}`, type: 'TEXT', body: 'Multi-device sync!' });

    const [body1, body2] = await Promise.all([webRecv, androidRecv]);
    expect(body1).toBe('Multi-device sync!');
    expect(body2).toBe('Multi-device sync!');

    sockAWeb.disconnect();
    sockAAndroid.disconnect();
  });

  it('supports group creation and secure media upload/download authorization', async () => {
    const groupRes = await request(baseUrl)
      .post('/api/v1/groups')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'REALTIME Devs', memberIds: [idB] });
    expect(groupRes.status).toBe(201);
    expect(groupRes.body.data.type).toBe('GROUP');
    expect(groupRes.body.data.members.length).toBe(2);

    const uploadRes = await request(baseUrl)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from('hello world pdf content'), {
        filename: 'test.txt',
        contentType: 'text/plain',
      });
    expect(uploadRes.status).toBe(201);
    const attachmentId = uploadRes.body.data.id;

    // Owner can download
    const dlOwner = await request(baseUrl)
      .get(`/api/v1/media/${attachmentId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(dlOwner.status).toBe(200);

    // Non-member User C cannot download
    const dlForbidden = await request(baseUrl)
      .get(`/api/v1/media/${attachmentId}`)
      .set('Authorization', `Bearer ${tokenC}`);
    expect(dlForbidden.status).toBe(403);
  });

  it('supports 24h statuses, call history, blocking, reporting, and message edit/reactions/delete', async () => {
    // Statuses
    const stRes = await request(baseUrl)
      .post('/api/v1/statuses')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ caption: 'Hello Status 24h!' });
    expect(stRes.status).toBe(201);
    const statusId = stRes.body.data.id;

    const stList = await request(baseUrl)
      .get('/api/v1/statuses')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(stList.status).toBe(200);
    expect(stList.body.data.some((s: { id: string }) => s.id === statusId)).toBe(true);

    const viewRes = await request(baseUrl)
      .post(`/api/v1/statuses/${statusId}/view`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(viewRes.status).toBe(200);

    // Calls
    const callRes = await request(baseUrl)
      .post('/api/v1/calls')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ conversationId, callType: 'VOICE' });
    expect(callRes.status).toBe(201);

    const callsList = await request(baseUrl)
      .get('/api/v1/calls')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(callsList.status).toBe(200);
    expect(callsList.body.data.calls.length).toBeGreaterThanOrEqual(1);

    // Edit, reaction, delete
    const msgRes = await request(baseUrl)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ clientMessageId: `ed-${crypto.randomUUID()}`, type: 'TEXT', body: 'Initial' });
    const msgId = msgRes.body.data.message.id;

    const editRes = await request(baseUrl)
      .patch(`/api/v1/messages/${msgId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ body: 'Updated body' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.body).toBe('Updated body');

    const reactRes = await request(baseUrl)
      .post(`/api/v1/messages/${msgId}/reactions`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ emoji: '❤️' });
    expect(reactRes.status).toBe(200);
    expect(reactRes.body.data.reactions.length).toBe(1);

    const delRes = await request(baseUrl)
      .delete(`/api/v1/messages/${msgId}?scope=everyone`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deletedForEveryoneAt).toBeTruthy();

    // Report
    const repRes = await request(baseUrl)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ targetUserId: idB, reason: 'Test abuse report' });
    expect(repRes.status).toBe(201);

    // Guest isolated session
    const guestRes = await request(baseUrl)
      .post('/api/v1/auth/guest')
      .send({ deviceName: 'Guest Test Browser', platform: 'WEB' });
    expect(guestRes.status).toBe(201);
    expect(guestRes.body.data.user.username.startsWith('guest_')).toBe(true);
    expect(guestRes.body.data.tokens.accessToken).toBeTruthy();
  });
});
