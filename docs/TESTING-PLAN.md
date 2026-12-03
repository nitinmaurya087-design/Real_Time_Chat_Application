# Testing Plan — REALTIME

## 1. Test Pyramid
- **Unit Tests (`vitest`):** Validators, auth token/hash helpers, privacy filters, idempotency logic.
- **API Integration Tests (`vitest` + `supertest`):** Real PostgreSQL test database — registration, login, refresh rotation, logout, profile search, direct conversation deduplication, message pagination, group permissions, media upload/download, blocking, admin moderation.
- **Socket.IO Real-Time Integration Tests (`socket.io-client`):** Two-client real-time send/ack/new, unauthorized room join rejection, duplicate `clientMessageId` deduplication, delivered/read receipts, typing, offline disconnect & reconnect `sync:request`.
- **Web Build & Component Tests:** Vite production build + TypeScript strict check + React Testing Library / Playwright smoke tests.
- **Android Smoke Tests:** Expo TypeScript check + component/store tests.
- **Security Tests:** IDOR checks, invalid/revoked tokens, blocked user send rejection, rate limit verification.

## 2. Critical Acceptance Scenarios (A–O)
All 15 critical scenarios from the specification (User A & B register -> search -> conversation -> send -> instant receive -> PostgreSQL persist -> read receipt -> disconnect -> send while offline -> reconnect sync -> Web + Android multi-device sync) are covered by automated integration tests and verified before marking complete.
