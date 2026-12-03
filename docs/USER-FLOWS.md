# User Flows — REALTIME

## 1. Registration & Onboarding Flow
1. User opens Web or Android app -> Landing / Auth screen.
2. User submits `username`, `displayName`, `email`, `password`, and `deviceName`.
3. API validates input with shared Zod schema, hashes password with Argon2id, creates `User`, `UserProfile`, `Device`, and `Session` in a Prisma transaction.
4. API returns short-lived `accessToken`, `refreshToken`, `user`, and `deviceId`.
5. Client stores tokens securely (HttpOnly cookie / memory + secure storage on Android), loads conversations via `GET /api/v1/conversations`, and connects Socket.IO with `auth: { token, deviceId }`.

## 2. One-to-One Messaging & Receipt Flow
1. User A searches for User B via `GET /api/v1/users/search?q=`.
2. User A clicks User B -> `POST /api/v1/conversations/direct` returns existing or newly created direct conversation.
3. User A composes message -> generates `clientMessageId` (UUID) -> emits `message:send` over Socket.IO (or `POST /api/v1/conversations/:id/messages` fallback).
4. Server verifies membership & block status, deduplicates by `(conversationId, senderId, clientMessageId)`, assigns monotonic `sequence`, persists in PostgreSQL, updates `lastMessageId`.
5. Server emits `message:ack` to User A's socket and `message:new` to all active devices of User A and User B.
6. User B's client receives `message:new` -> emits `receipt:delivered` -> Server updates `MessageReceipt.deliveredAt` and emits `receipt:update`.
7. User B opens conversation -> client emits `receipt:read` -> Server updates `MessageReceipt.readAt` and emits `receipt:update` (if privacy settings allow).

## 3. Offline & Multi-Device Recovery Flow
1. User B disconnects (network drop or app closed).
2. User A sends messages; server persists them in PostgreSQL.
3. User B reconnects on Web or Android -> Socket.IO authenticates -> client emits `sync:request` with `{ lastSequenceByConversation }`.
4. Server queries missed messages (`sequence > lastSequence`) and receipt updates, returns `sync:result`.
5. Client reconciles state seamlessly without duplicates.
