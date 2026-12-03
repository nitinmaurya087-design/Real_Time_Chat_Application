# Requirements Specification — REALTIME

## 1. Functional Requirements (M01–M14)
- **M01 Authentication & Account:** Registration, login, logout, logout-all, email verification interface, password reset interface, Argon2id password hashing, JWT access tokens, rotating refresh tokens stored hashed in DB, device/session listing & revocation, account deletion. (Phone OTP gated behind real provider config).
- **M02 Profile & Discovery:** Display name, unique username, avatar, bio/about, privacy-aware user search (paginated, hides private email/phone), contacts add/remove, block/unblock, report user.
- **M03 Conversations:** Deterministic direct conversation uniqueness, conversation list with last message preview, unread count, pin/mute/archive, pagination, membership verification.
- **M04 Messaging:** Text messages, server-generated UUIDs & sequence numbers, client idempotency key (`clientMessageId`), persist-before-ack, reply, edit, delete-for-self, delete-for-everyone, forward, reactions, search, pagination.
- **M05 Real-Time Events:** Authenticated Socket.IO connections, authorized room join/leave, `message:send`, `message:ack`, `message:new`, `receipt:delivered`, `receipt:read`, `receipt:update`, `typing:start/stop`, `presence:update`, `sync:request/result`.
- **M06 Receipts & Presence:** Sent (persisted), Delivered (recipient device ack), Read (opened/read respecting privacy), Online/Offline with heartbeat + last seen privacy rules.
- **M07 Groups:** Create group, name/avatar/description, add/remove members, admin roles, promote/demote, leave group, group membership audit.
- **M08 Media & Files:** Authenticated upload, MIME allowlist & size caps, local/S3 storage adapter, private authorized download, image/PDF/document/audio previews.
- **M09 Notifications:** In-app notification records, web notifications API, Expo push token registration & adapter (unconfigured without credentials), mute per conversation.
- **M10 Multi-Device Sync:** Multiple concurrent device sessions (Web + Android), per-device registration, shared history, cursor-based reconnect sync, read state sync, individual/all device revocation.
- **M11 Privacy & Security:** Block/report, privacy settings (avatar, about, last seen, read receipts), rate limiting, Helmet headers, strict CORS, input validation, audit logs, E2EE architecture design.
- **M12 Voice & Video Calling (Later Milestone):** WebRTC signaling events, call invite/accept/reject/end, call history records, STUN/TURN configuration interface.
- **M13 Status / Stories (Later Milestone):** 24-hour expiring photo/text/video statuses, audience privacy, viewer list, cleanup.
- **M14 Admin & Operations:** Role-protected admin routes, minimal-data user lookup, abuse report queue, suspend/restore user, audit logs, system health & metrics.

## 2. Non-Functional Requirements
- **Reliability:** Persist before ack; idempotent send; graceful reconnect recovery.
- **Performance:** Cursor-based pagination, indexed queries (`conversation_id, sequence`).
- **Maintainability:** Strict TypeScript, shared contracts & Zod validators, ESLint/typecheck, Prisma migrations.
- **Privacy:** Never log message bodies, passwords, or tokens.
