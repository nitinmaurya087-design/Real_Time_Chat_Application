# Architectural Decisions Log — REALTIME

## ADR-001: npm workspaces over pnpm
- **Context:** `npm` 11.17.0 is installed; `pnpm` is not installed on the host.
- **Decision:** Use `npm workspaces` across `apps/*` and `packages/*`.
- **Consequence:** Zero external package manager installation needed; standard `npm install` and `npm run` work everywhere.

## ADR-002: Vite + React + Tailwind CSS for Web Client
- **Context:** Blueprint allows Vite or Next.js for `apps/web`.
- **Decision:** Use Vite + React 19 + TypeScript + Tailwind CSS v4.
- **Consequence:** Fast builds, clean SPA architecture communicating directly with `/api/v1` and Socket.IO, easy deployment to Vercel/static hosting.

## ADR-003: Local PostgreSQL 16 + Docker Compose Template
- **Context:** Docker is not installed on the current macOS host, while PostgreSQL 16.16 is installed and running locally via Homebrew.
- **Decision:** Use the local PostgreSQL 16 instance for development/testing and also provide `infra/docker-compose.yml` for portable environments.

## ADR-004: Local Storage & Dev-Only Email/Push Adapters
- **Context:** No external S3, SMTP, or FCM/Expo push credentials are provided.
- **Decision:** Implement clean provider interfaces (`StorageProvider`, `EmailProvider`, `PushProvider`) with local filesystem storage and explicitly labeled development adapters. External delivery is never faked.
