# REALTIME — Real-Time Messaging Platform

**REALTIME** is an independent, production-oriented real-time messaging platform featuring a shared Node.js/Express/Socket.IO/PostgreSQL backend, a responsive React + TypeScript web application, and a React Native + Expo Android application.

## Monorepo Structure
- `apps/api` — Node.js + Express + Socket.IO + Prisma (PostgreSQL)
- `apps/web` — React + TypeScript + Vite + Tailwind CSS
- `apps/mobile` — React Native + Expo + TypeScript (Android)
- `packages/contracts` — Shared TypeScript DTOs & Socket.IO event contracts
- `packages/validators` — Shared Zod schemas
- `docs/` — Complete architecture, PRD, ERD, API, Socket.IO, security, and progress docs
- `infra/` — Docker Compose for local PostgreSQL/Redis

## Quick Start
1. Copy `.env.example` to `.env` and configure `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`.
2. Start PostgreSQL (local or `docker compose -f infra/docker-compose.yml up -d`).
3. Install dependencies:
   ```bash
   npm install
   ```
4. Build shared packages and run database migrations:
   ```bash
   npm run build:contracts
   npx prisma migrate deploy --workspace=@realtime/api
   ```
5. Start backend & web app:
   ```bash
   npm run dev:api
   npm run dev:web
   ```
6. Start Android Expo client:
   ```bash
   npm run dev:mobile
   ```
