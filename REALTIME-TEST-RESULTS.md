# REALTIME — Test Results

**Execution Date:** 2026-12-04

## 1. Automated Monorepo Verification (Post-Final-Edit)
- `npm run build:contracts` → **PASS** (exit code 0)
- `npm run typecheck` (`contracts`, `validators`, `api`, `web`, `mobile`) → **PASS** (exit code 0)
- `npm run build` (`contracts`, `validators`, `api`, `web` 348.74 kB) → **PASS** (exit code 0)
- `npm run test`:
  - `@realtime/validators`: **3/3 PASSED**
  - `@realtime/api` (`src/tests/integration.test.ts` against PostgreSQL 16 + live Express + Socket.IO): **8/8 PASSED** (health/DB, register/refresh rotation, search privacy, direct uniqueness, anti-IDOR, real-time send/ack/new + idempotency + read receipts + offline `sync:request`, Web+Android multi-device sync, groups + media anti-IDOR, 24h statuses + call history + edit/reaction/delete + report)
  - `@realtime/web` (`src/lib/helpers.test.ts`): **2/2 PASSED**
- `scripts/prod-smoke-test.mjs` (executed against `NODE_ENV=production node apps/api/dist/server.js`): **11/11 PASSED**
- `vercel deploy --prod --yes`: **DEPLOYED** (`https://realtime-web-flax.vercel.app`)
