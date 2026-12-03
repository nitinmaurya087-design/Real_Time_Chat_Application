import crypto from 'node:crypto';
import { io } from 'socket.io-client';

const API_BASE = process.env.API_URL || 'http://127.0.0.1:4000/api/v1';
const SOCKET_URL = process.env.SOCKET_URL || 'http://127.0.0.1:4000';

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function api(path, options = {}, token) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, json };
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const s = io(SOCKET_URL, { auth: { token }, transports: ['websocket'], forceNew: true });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

async function main() {
  const run = crypto.randomUUID().slice(0, 8);
  const pass = 'ProdTest123!';
  const results = [];
  const record = (name, ok) => {
    results.push({ name, ok });
    console.log(`${ok ? '✅' : '❌'} ${name}`);
  };

  // 1. Health & Readiness
  const rootHealth = await fetch(`${SOCKET_URL}/health`);
  assert(rootHealth.status === 200, 'Root /health failed');
  const ready = await api('/ready');
  assert(ready.status === 200 && ready.json.data.database === 'connected', '/ready failed');
  record('Health & DB Readiness', true);

  // 2. Register Account A, Account B, Account C
  const regA = await api('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      username: `qa_a_${run}`,
      displayName: 'QA Account A',
      email: `qa_a_${run}@example.com`,
      password: pass,
      deviceName: 'QA Web A',
      platform: 'WEB',
    }),
  });
  assert(regA.status === 201, 'Register A failed');
  let tokenA = regA.json.data.tokens.accessToken;
  let refreshA = regA.json.data.tokens.refreshToken;
  const idA = regA.json.data.user.id;

  const regB = await api('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      username: `qa_b_${run}`,
      displayName: 'QA Account B',
      email: `qa_b_${run}@example.com`,
      password: pass,
      deviceName: 'QA Android B',
      platform: 'ANDROID',
    }),
  });
  assert(regB.status === 201, 'Register B failed');
  const tokenB = regB.json.data.tokens.accessToken;
  const idB = regB.json.data.user.id;

  const regC = await api('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      username: `qa_c_${run}`,
      displayName: 'QA Account C',
      email: `qa_c_${run}@example.com`,
      password: pass,
      deviceName: 'QA Web C',
      platform: 'WEB',
    }),
  });
  assert(regC.status === 201, 'Register C failed');
  const tokenC = regC.json.data.tokens.accessToken;

  // Invalid password check
  const badLogin = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: `qa_a_${run}`, password: 'WrongPassword!' }),
  });
  assert(badLogin.status === 401, 'Invalid password should return 401');

  // Refresh rotation
  const refRes = await api('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: refreshA }),
  });
  assert(refRes.status === 200, 'Refresh rotation failed');
  tokenA = refRes.json.data.accessToken;
  refreshA = refRes.json.data.refreshToken;
  record('Auth (Register, Invalid Login, Refresh Rotation)', true);

  // 3. Search & Direct Conversation
  const search = await api(`/users/search?q=qa_b_${run}`, {}, tokenA);
  assert(search.status === 200 && search.json.data.users.length === 1, 'Search B failed');
  assert(search.json.data.users[0].email === undefined, 'Private email must not be exposed');

  const convRes = await api('/conversations/direct', {
    method: 'POST',
    body: JSON.stringify({ targetUserId: idB }),
  }, tokenA);
  assert(convRes.status === 200, 'Direct conversation failed');
  const convId = convRes.json.data.id;
  record('User Discovery & Direct Conversation', true);

  // 4. Socket.IO Real-Time Messaging, Typing, Receipts, Idempotency
  const sockA = await connectSocket(tokenA);
  const sockB = await connectSocket(tokenB);

  const typingPromise = new Promise((res) => sockB.once('typing:update', res));
  sockA.emit('typing:start', { conversationId: convId });
  const typingEv = await typingPromise;
  assert(typingEv.isTyping === true, 'Typing indicator failed');
  record('Presence & Typing Indicators', true);

  const clientMsgId = `qa-${crypto.randomUUID()}`;
  const ackP = new Promise((res) => sockA.once('message:ack', res));
  const newP = new Promise((res) => sockB.once('message:new', res));
  sockA.emit('message:send', {
    conversationId: convId,
    clientMessageId: clientMsgId,
    type: 'TEXT',
    body: 'Hello B from QA!',
  });
  const [ack, recv] = await Promise.all([ackP, newP]);
  assert(ack.messageId === recv.id, 'Ack and new message mismatch');

  // Idempotency
  const dup = await api(`/conversations/${convId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ clientMessageId: clientMsgId, type: 'TEXT', body: 'Hello B from QA!' }),
  }, tokenA);
  assert(dup.status === 200 && dup.json.data.deduplicated === true, 'Idempotency check failed');

  // Receipts
  const readP = new Promise((res) => sockA.once('receipt:update', res));
  sockB.emit('receipt:read', { conversationId: convId, upToSequence: ack.sequence });
  const readEv = await readP;
  assert(readEv.status === 'READ', 'Read receipt failed');
  record('1:1 Real-Time Messaging, Idempotency & Receipts', true);

  // 5. Message Features (Reply, Edit, Reaction, Search, Delete)
  const replyRes = await api(`/conversations/${convId}/messages`, {
    method: 'POST',
    body: JSON.stringify({
      clientMessageId: `rep-${crypto.randomUUID()}`,
      type: 'TEXT',
      body: 'Reply to A',
      replyToId: ack.messageId,
    }),
  }, tokenB);
  assert(replyRes.status === 201 && replyRes.json.data.message.replyToId === ack.messageId, 'Reply failed');
  const replyId = replyRes.json.data.message.id;

  const editRes = await api(`/messages/${replyId}`, {
    method: 'PATCH',
    body: JSON.stringify({ body: 'Edited reply from B' }),
  }, tokenB);
  assert(editRes.status === 200 && editRes.json.data.body === 'Edited reply from B', 'Edit failed');

  const reactRes = await api(`/messages/${replyId}/reactions`, {
    method: 'POST',
    body: JSON.stringify({ emoji: '🔥' }),
  }, tokenA);
  assert(reactRes.status === 200 && reactRes.json.data.reactions.length === 1, 'Reaction failed');

  const msgSearch = await api(`/conversations/${convId}/messages/search?q=Edited`, {}, tokenA);
  assert(msgSearch.status === 200 && msgSearch.json.data.messages.length === 1, 'Message search failed');

  const delRes = await api(`/messages/${replyId}?scope=everyone`, { method: 'DELETE' }, tokenB);
  assert(delRes.status === 200 && delRes.json.data.deletedForEveryoneAt, 'Delete for everyone failed');
  record('Message Features (Reply, Edit, React, Search, Delete)', true);

  // 6. Offline Recovery
  sockB.disconnect();
  const offMsg = await api(`/conversations/${convId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ clientMessageId: `off-${crypto.randomUUID()}`, type: 'TEXT', body: 'Offline QA msg' }),
  }, tokenA);
  assert(offMsg.status === 201, 'Offline send failed');

  const sockB2 = await connectSocket(tokenB);
  const syncP = new Promise((res) => sockB2.once('sync:result', res));
  sockB2.emit('sync:request', { cursors: { [convId]: ack.sequence } });
  const syncRes = await syncP;
  const missed = syncRes.messagesByConversation[convId] || [];
  assert(missed.some((m) => m.body === 'Offline QA msg'), 'Offline sync missed message');
  record('Offline Disconnect & Reconnect Sync', true);

  // 7. Groups
  const grp = await api('/groups', {
    method: 'POST',
    body: JSON.stringify({ title: 'QA Group', memberIds: [idB] }),
  }, tokenA);
  assert(grp.status === 201, 'Group create failed');
  const grpId = grp.json.data.id;
  const unauthGrp = await api(`/conversations/${grpId}/messages`, {}, tokenC);
  assert(unauthGrp.status === 403, 'Non-member must get 403');
  record('Groups & Membership Authorization', true);

  // 8. Media Authorization
  const form = new FormData();
  form.append('file', new Blob(['qa-media-bytes'], { type: 'text/plain' }), 'qa.txt');
  const up = await api('/media/upload', { method: 'POST', body: form }, tokenA);
  assert(up.status === 201, 'Media upload failed');
  const mediaId = up.json.data.id;

  const dlOk = await fetch(`${SOCKET_URL}/api/v1/media/${mediaId}`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert(dlOk.status === 200, 'Authorized media download failed');

  const dlForbid = await fetch(`${SOCKET_URL}/api/v1/media/${mediaId}`, {
    headers: { Authorization: `Bearer ${tokenC}` },
  });
  assert(dlForbid.status === 403, 'Unauthorized media download must return 403');
  record('Media Upload & Authorization (Anti-IDOR)', true);

  // 9. Multi-device & Session Revocation
  const login2 = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: `qa_a_${run}`,
      password: pass,
      deviceName: 'QA Device 2',
      platform: 'ANDROID',
    }),
  });
  assert(login2.status === 200, '2nd device login failed');
  const tokenA2 = login2.json.data.tokens.accessToken;
  const devices = await api('/devices', {}, tokenA);
  assert(devices.status === 200 && devices.json.data.length >= 2, 'Multi-device listing failed');

  const logoutRes = await api('/auth/logout', { method: 'POST' }, tokenA);
  assert(logoutRes.status === 200, 'Logout failed');
  const afterRevoke = await api('/users/me', {}, tokenA);
  assert(afterRevoke.status === 401, 'Revoked session must return 401');
  const device2Ok = await api('/users/me', {}, tokenA2);
  assert(device2Ok.status === 200, 'Other device session should remain active');
  record('Multi-Device Sessions & Revocation', true);

  // 10. Security Checks
  const noAuth = await api('/conversations');
  assert(noAuth.status === 401, 'Unauthenticated request must return 401');
  const badJwt = await api('/conversations', {}, 'invalid.jwt.value');
  assert(badJwt.status === 401, 'Invalid JWT must return 401');
  record('Security (Unauthenticated, Invalid JWT)', true);

  sockA.disconnect();
  sockB2.disconnect();
  console.log(`\n🎉 All ${results.length}/${results.length} production smoke-test suites PASSED against ${API_BASE}`);
}

main().catch((err) => {
  console.error('❌ Smoke test failed:', err);
  process.exit(1);
});
