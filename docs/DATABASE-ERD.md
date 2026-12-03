# Database ERD & Schema Design — REALTIME

## Entity Relationship Diagram
```mermaid
erDiagram
  users ||--|| user_profiles : has
  users ||--o{ devices : owns
  devices ||--o{ sessions : has
  users ||--o{ sessions : owns
  users ||--o{ contacts : owns
  users ||--o{ conversation_members : joins
  conversations ||--o{ conversation_members : contains
  conversations ||--o{ messages : stores
  users ||--o{ messages : sends
  messages ||--o{ message_receipts : tracks
  messages ||--o{ attachments : has
  messages ||--o{ message_reactions : has
  users ||--o{ blocks : blocks
  users ||--o{ reports : files
  users ||--o{ notifications : receives
  users ||--o{ statuses : posts
  statuses ||--o{ status_views : viewed_by
  conversations ||--o{ calls : hosts
```

## Core Tables & Indexes
- `users`: UUID PK, `username` (unique), `email` (unique nullable), `phone` (unique nullable), `passwordHash` (Argon2id), `role` (`USER` | `ADMIN`), `status` (`ACTIVE` | `SUSPENDED` | `DELETED`), `emailVerifiedAt`, `deletedAt`.
- `user_profiles`: `userId` PK/FK, `displayName`, `avatarKey`, `bio`, `lastSeenVisibility`, `avatarVisibility`, `aboutVisibility`, `readReceiptsEnabled`.
- `devices`: UUID PK, `userId` FK, `deviceName`, `platform` (`WEB` | `ANDROID` | `OTHER`), `pushToken`, `lastActiveAt`, `revokedAt`.
- `sessions`: UUID PK, `userId` FK, `deviceId` FK, `refreshTokenHash`, `expiresAt`, `revokedAt`.
- `contacts`: `(ownerUserId, contactUserId)` unique, `nickname`.
- `conversations`: UUID PK, `type` (`DIRECT` | `GROUP`), `directKey` (unique nullable deterministic `min(u1,u2):max(u1,u2)`), `title`, `description`, `avatarKey`, `createdBy`, `lastMessageId`, `lastMessageAt`.
- `conversation_members`: `(conversationId, userId)` unique, `role` (`OWNER` | `ADMIN` | `MEMBER`), `joinedAt`, `leftAt`, `mutedUntil`, `archivedAt`, `pinnedAt`, `lastReadSequence`.
- `messages`: UUID PK, `conversationId` FK, `senderId` FK, `clientMessageId`, `type` (`TEXT` | `IMAGE` | `VIDEO` | `DOCUMENT` | `AUDIO` | `VOICE` | `SYSTEM`), `body`, `replyToId`, `forwardedFromId`, `sequence` (Int per conversation), `editedAt`, `deletedForEveryoneAt`, `deletedForUserIds` (String[]), unique `(conversationId, senderId, clientMessageId)`, index `(conversationId, sequence)`.
- `message_receipts`: `(messageId, userId)` unique, `deviceId` nullable, `deliveredAt`, `readAt`.
- `message_reactions`: `(messageId, userId, emoji)` unique.
- `attachments`: UUID PK, `messageId` nullable FK, `ownerId` FK, `storageKey`, `originalName`, `mimeType`, `sizeBytes`, `checksum`, `durationMs` nullable.
- `blocks`: `(blockerId, blockedId)` unique.
- `reports`: UUID PK, `reporterId`, `targetUserId` nullable, `targetMessageId` nullable, `reason`, `status` (`OPEN` | `REVIEWING` | `RESOLVED` | `DISMISSED`).
- `notifications`: UUID PK, `userId` FK, `type`, `title`, `body`, `metadata`, `readAt`.
- `statuses` & `status_views`: 24-hour expiring statuses with viewer tracking.
- `calls`: UUID PK, `conversationId`, `callerId`, `callType` (`VOICE` | `VIDEO`), `status`, `startedAt`, `endedAt`.
- `audit_logs`: UUID PK, `actorId`, `action`, `targetType`, `targetId`, `metadata`, `ipAddress`, `createdAt`.
