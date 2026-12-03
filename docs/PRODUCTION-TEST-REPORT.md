# Production Test Report — REALTIME

**Test Date:** 2026-12-03  
**Test Suite:** `scripts/prod-smoke-test.mjs`  
**Target Under Test:** Compiled production API (`NODE_ENV=production node apps/api/dist/server.js`) connected to PostgreSQL 16 + Live Vercel Web Deployment (`https://realtime-web-flax.vercel.app`).

## 1. Live Web Endpoint Verification
- `curl -sI https://realtime-web-flax.vercel.app` → `HTTP/2 200` (**DEPLOYED & VERIFIED**).

## 2. Two-Account End-to-End Smoke Test Results (11/11 PASSED)
| # | Scenario | Status |
| :--- | :--- | :--- |
| 1 | Root `/health` & `/api/v1/ready` DB connectivity | **TESTED (PASS)** |
| 2 | Auth: Register A & B, Invalid Password (401), Refresh Rotation | **TESTED (PASS)** |
| 3 | User Discovery (no private email leak) & Deterministic 1:1 Conversation | **TESTED (PASS)** |
| 4 | Presence & Typing Indicators (`typing:start` -> `typing:update`) | **TESTED (PASS)** |
| 5 | 1:1 Real-Time Messaging, Idempotency (`deduplicated: true`) & Read Receipts | **TESTED (PASS)** |
| 6 | Message Features: Reply, Edit, Reaction, Search, Delete-for-Everyone | **TESTED (PASS)** |
| 7 | Offline Disconnect & Reconnect `sync:request` Recovery | **TESTED (PASS)** |
| 8 | Group Creation & Non-Member 403 Enforcement | **TESTED (PASS)** |
| 9 | Media Upload & Authorized/Unauthorized Download (Anti-IDOR 403) | **TESTED (PASS)** |
| 10 | Multi-Device Sessions (Web + Android) & Individual Session Revocation | **TESTED (PASS)** |
| 11 | Security: Unauthenticated 401 & Invalid JWT 401 | **TESTED (PASS)** |

## 3. Pending Live-Render Verification
Once `realtime-api` is provisioned on Render by the owner, run:
```bash
API_URL=https://<render-url>/api/v1 SOCKET_URL=https://<render-url> node scripts/prod-smoke-test.mjs
```
