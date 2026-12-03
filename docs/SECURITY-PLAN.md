# Security & Privacy Plan — REALTIME

## 1. Authentication & Session Security
- **Password Hashing:** `argon2` (Argon2id) with safe memory/time parameters. Plaintext passwords are never stored or logged.
- **Tokens:** Short-lived JWT access tokens (15m) + rotating refresh tokens (30d) stored as SHA-256 hashes in PostgreSQL `sessions` table. Reuse of a revoked refresh token triggers session family revocation.
- **Storage:** Web uses memory for access tokens + `HttpOnly; SameSite=Lax` cookies (or secure refresh endpoint); Android uses `expo-secure-store`.

## 2. Authorization & Input Validation
- **Anti-IDOR:** Every REST endpoint and Socket.IO event verifies `userId` from the verified JWT and checks active `ConversationMember` / `Device` / `Attachment` ownership.
- **Zod Validation:** All request bodies, query params, and Socket.IO payloads are validated with shared `@realtime/validators` schemas.
- **Headers & CORS:** `helmet` security headers, strict `CORS_ORIGIN` allowlist, JSON body limits, and `express-rate-limit` on auth and messaging routes.

## 3. Privacy & E2EE Design
- **Privacy Preferences:** Users control visibility of `lastSeen`, `avatar`, `about`, and `readReceiptsEnabled`.
- **Blocks & Reports:** Blocked users cannot send messages or view presence; reports are queued for admin review.
- **E2EE Future Design:** Deferred to Advanced milestone per blueprint; will use an audited Signal Protocol (`libsignal`) / MLS key-agreement architecture with per-device identity keys, signed pre-keys, and safety number verification—never custom cryptography.
