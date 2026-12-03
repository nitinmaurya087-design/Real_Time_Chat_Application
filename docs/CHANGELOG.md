# Changelog — REALTIME

## [1.0.0] - 2026-12-03
- **Phase 0:** Initialized Git repository, PostgreSQL 16 database (`realtime`), and complete 18-file documentation suite in `docs/`.
- **Phase 1:** Built `npm workspaces` monorepo with `@realtime/contracts`, `@realtime/validators`, `infra/docker-compose.yml`, and `.env.example`.
- **Phase 2 & 3:** Implemented Prisma PostgreSQL schema & migrations, Argon2id + JWT + rotating refresh token auth, privacy-aware user search, contacts, blocks, reports, deterministic direct conversations, idempotent messaging, Socket.IO gateway, delivery/read receipts, typing, presence, offline cursor sync, groups, secure media upload/download, statuses, calls, and admin console.
- **Phase 4:** Built responsive React 19 + TypeScript + Tailwind CSS v4 web application (`apps/web`) with light/dark mode, voice notes, media previews, and offline reconnect recovery.
- **Phase 5:** Built React Native + Expo Android application (`apps/mobile`) with `expo-secure-store`, EAS build config (`eas.json`), and multi-device Socket.IO sync.
- **Phase 8:** Added GitHub Actions CI workflow (`.github/workflows/ci.yml`), verified all unit/integration tests and production builds, and pushed to GitHub.
