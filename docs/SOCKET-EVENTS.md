# Socket.IO Event Contract — REALTIME

All connections authenticate via `socket.handshake.auth.token` (JWT access token) and `deviceId`.
The server derives `userId` exclusively from the verified token and joins `user:<userId>` plus authorized `conv:<conversationId>` rooms.

## Client -> Server Events
| Event | Payload | Validation & Rules |
| :--- | :--- | :--- |
| `conversation:join` | `{ conversationId }` | Verifies active membership; rejects unauthorized users |
| `message:send` | `{ conversationId, clientMessageId, type, body?, attachmentIds?, replyToId?, forwardedFromId? }` | Zod validated, membership + block checked, rate-limited, idempotent |
| `receipt:delivered` | `{ conversationId, messageId }` | Marks delivered for authenticated user; broadcasts `receipt:update` |
| `receipt:read` | `{ conversationId, upToSequence }` | Marks read up to sequence; updates `lastReadSequence`; broadcasts `receipt:update` |
| `typing:start` | `{ conversationId }` | Ephemeral, rate-limited, broadcast to conversation members |
| `typing:stop` | `{ conversationId }` | Ephemeral broadcast to conversation members |
| `sync:request` | `{ cursors: Record<string, number> }` | Returns missed messages & receipts since last sequence |
| `presence:heartbeat` | `{}` | Refreshes active connection TTL |
| `call:signal` | `{ conversationId, targetUserId, callId, signalType, payload }` | WebRTC offer/answer/ICE signaling |

## Server -> Client Events
| Event | Payload | Description |
| :--- | :--- | :--- |
| `message:ack` | `{ clientMessageId, messageId, conversationId, sequence, createdAt }` | Sent to sender only after DB commit |
| `message:new` | `MessageDTO` | Broadcast to all authorized members' active devices |
| `message:updated` | `MessageDTO` | Broadcast on edit, delete-for-everyone, or reaction |
| `receipt:update` | `{ conversationId, messageId?, upToSequence?, userId, status, timestamp }` | Delivery/read status update |
| `typing:update` | `{ conversationId, userId, isTyping }` | Typing indicator |
| `presence:update` | `{ userId, online, lastSeen }` | Privacy-filtered online/lastSeen status |
| `conversation:update` | `ConversationDTO` | Group changes, mute/pin, or new conversation |
| `sync:result` | `{ conversations, messagesByConversation }` | Missed-event recovery payload |
| `call:incoming` / `call:signal` | `{ callId, conversationId, fromUserId, callType, signalType, payload }` | WebRTC call events |
| `error` | `{ code, message, correlationId }` | Safe error without stack traces |
