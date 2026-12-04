# REALTIME — Feature Completion Matrix

**Legend:**
- `IMPLEMENTED_AND_TESTED`: Real backend + DB + automated test executed & passed locally.
- `IMPLEMENTED_BUT_UNTESTED`: Implemented in code, compiles cleanly, not covered by automated E2E test yet.
- `PARTIALLY_IMPLEMENTED`: Backend/Web complete, Mobile or advanced sub-feature incomplete.
- `UI_ONLY`: Visual UI exists without live backend wiring.
- `NOT_IMPLEMENTED`: Not built yet.
- `BLOCKED_BY_CREDENTIALS`: Code/adapter ready, external provider credentials required.

| Feature | Backend API + DB | Web Client | Android Client | Classification | Evidence / Gap |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Registration & Login | Yes (Argon2id + JWT) | Yes | Yes (`SecureStore`) | **IMPLEMENTED_AND_TESTED** | `auth.ts`, 11/11 smoke test + 7/7 Vitest |
| Refresh Token Rotation & Revocation | Yes (SHA-256 + reuse detection) | Yes (auto-refresh) | Yes (auto-refresh) | **IMPLEMENTED_AND_TESTED** | `auth.ts`, tested in `integration.test.ts` |
| One-to-One Messaging | Yes (idempotent, Postgres) | Yes (WhatsApp-style) | Yes | **IMPLEMENTED_AND_TESTED** | `messageService.ts`, `prod-smoke-test.mjs` |
| Group Messaging | Yes (create, roles, members) | Yes (create + info panel) | View/Send only | **PARTIALLY_IMPLEMENTED** | Android lacks Group Create/Manage UI |
| Real-Time Socket.IO Events | Yes (auth + rooms) | Yes | Yes | **IMPLEMENTED_AND_TESTED** | `socket.ts`, tested with 2 live clients |
| Online Presence & Typing | Yes | Yes | Yes | **IMPLEMENTED_AND_TESTED** | `presence.ts`, `prod-smoke-test.mjs` |
| Sent, Delivered & Read Receipts | Yes (DB + Socket) | Yes (✓ / ✓✓) | Yes (✓ / ✓✓) | **IMPLEMENTED_AND_TESTED** | `messageService.ts`, `prod-smoke-test.mjs` |
| Reply, Edit & Delete Messages | Yes | Yes | Reply only | **PARTIALLY_IMPLEMENTED** | Android lacks Edit/Delete UI |
| Reactions | Yes (`message_reactions`) | Yes | No | **PARTIALLY_IMPLEMENTED** | Android lacks Reactions UI |
| Image, Video & Document Upload | Yes (20MB, MIME allowlist, anti-IDOR) | Yes (preview + progress) | No | **PARTIALLY_IMPLEMENTED** | Uses local disk; Android lacks picker |
| Voice Messages | Yes (MIME audio/*) | Yes (`MediaRecorder`) | No | **PARTIALLY_IMPLEMENTED** | Android lacks audio recorder |
| User Profile & Privacy Settings | Yes | Yes | View/Theme only | **PARTIALLY_IMPLEMENTED** | Android lacks profile edit form |
| User & Message Search | Yes (privacy-aware) | Yes | User search only | **IMPLEMENTED_AND_TESTED** | `users.ts`, `conversations.ts` |
| Block & Report | Yes | Yes (RightInfoPanel) | No | **PARTIALLY_IMPLEMENTED** | Backend + Web complete; missing on Android |
| Multi-Device Session Management | Yes | Yes (`SettingsModal`) | Yes (Device list) | **IMPLEMENTED_AND_TESTED** | Tested Web + Android concurrent sync |
| In-App Notifications | Yes (`notifications` table) | Partial (API only) | No | **PARTIALLY_IMPLEMENTED** | No notification bell drawer in Web UI |
| Push Notifications (FCM / Web) | Token registration + adapter | No | No | **BLOCKED_BY_CREDENTIALS** | Requires Firebase/FCM credentials |
| Email Verification & Password Reset | Token DB + DevConsole adapter | No UI for reset/verify | No | **BLOCKED_BY_CREDENTIALS** | Requires SMTP/Resend credentials |
| S3 / Cloudflare R2 Storage | Interface only (`LocalStorageProvider`) | N/A | N/A | **BLOCKED_BY_CREDENTIALS** | Needs S3/R2 SDK + bucket credentials |
| Audio & Video Calling (WebRTC) | `call:signal` + `calls` table | Signal emit button only | No | **PARTIALLY_IMPLEMENTED** | No `RTCPeerConnection` UI; needs STUN/TURN |
| 24-Hour Status / Stories | Yes (`statuses` + views) | Yes (Statuses tab) | No | **IMPLEMENTED_BUT_UNTESTED** | Built & compiled; not in smoke suite |
| Admin Console | Yes (`/api/v1/admin/*`) | Yes (Admin tab) | N/A | **IMPLEMENTED_BUT_UNTESTED** | Built & compiled; not in smoke suite |
