# REALTIME — Security & Privacy Audit

## 1. Audited Security Controls
| Area | Implementation | File | Status |
| :--- | :--- | :--- | :--- |
| Password Hashing | Argon2id (`argon2.hash` with `argon2id`) | `apps/api/src/lib/security.ts` | **SECURE** |
| JWT Access Tokens | Short-lived (15m), separate `JWT_ACCESS_SECRET` | `apps/api/src/lib/security.ts` | **SECURE** |
| Refresh Token Rotation | 30d JWT + SHA-256 hash stored in `sessions`; reuse revokes all user sessions | `apps/api/src/routes/auth.ts` | **SECURE** |
| Resource Authorization (Anti-IDOR) | `verifyActiveMembership` on conversations/messages; owner/member check on media | `apps/api/src/services/conversationService.ts`, `apps/api/src/routes/media.ts` | **SECURE** |
| Socket.IO Auth | JWT verified in `io.use()`; active session checked in DB; `userId` never trusted from client | `apps/api/src/realtime/socket.ts` | **SECURE** |
| Input Validation | Shared Zod schemas (`@realtime/validators`) on all routes & socket events | `packages/validators/src/index.ts` | **SECURE** |
| Rate Limiting & Headers | `helmet`, strict CORS origin check (wildcard `*` blocked in prod), `express-rate-limit` on `/api/v1/auth` | `apps/api/src/app.ts`, `apps/api/src/config/env.ts` | **SECURE** |
| Privacy & Account Deletion | `lastSeenVisibility`, `avatarVisibility`, `aboutVisibility`, `readReceiptsEnabled`; soft-delete anonymizes PII | `apps/api/src/routes/users.ts`, `apps/api/src/routes/auth.ts` | **SECURE** |
| Mobile Token Storage | `expo-secure-store` (Android Keystore) | `apps/mobile/src/api.ts` | **SECURE** |

## 2. Security Gaps & Recommendations
1. **Web Token Storage (`apps/web/src/lib/api.ts`):** Currently stores `accessToken` + `refreshToken` in `sessionStorage`. Moving `refreshToken` to an `HttpOnly; Secure; SameSite=None` cookie (required for cross-origin Vercel -> Render) would harden against XSS.
2. **Rate Limiting Scope:** Add rate limiting on `POST /conversations/:id/messages` and `POST /media/upload` in addition to `/api/v1/auth`.
3. **Ephemeral Disk on Render Free Tier:** `STORAGE_PROVIDER=local` loses uploaded files on Render container restart; configure S3/R2 (`STORAGE_PROVIDER=s3`) before public media launch.
4. **Dependency Audit (`npm audit --omit=dev`):** `zod <4.6.6` high-severity advisory flagged (monorepo uses `zod@^3.24.2`); evaluate upgrading to Zod v4 in a planned dependency PR.
