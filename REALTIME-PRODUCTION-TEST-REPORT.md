# REALTIME — Production Test Report

**Date:** 2026-12-04  
**Live Backend:** `https://realtime-api-e2fe.onrender.com`  
**Live Frontend:** `https://realtime-web-flax.vercel.app`

## 1. Live Production Two-Account Smoke Test (`scripts/prod-smoke-test.mjs`)
Executed directly against `https://realtime-api-e2fe.onrender.com/api/v1` and `https://realtime-api-e2fe.onrender.com`:
- ✅ Health & DB Readiness (`/health` & `/api/v1/ready` -> `database: connected`)
- ✅ Auth (Register A & B, Invalid Login `401`, Refresh Token Rotation)
- ✅ User Discovery & Deterministic 1:1 Conversation
- ✅ Presence & Typing Indicators (`typing:start` -> `typing:update`)
- ✅ 1:1 Real-Time Messaging, Idempotency & Read Receipts
- ✅ Message Features (Reply, Edit, React, Search, Delete-for-Everyone)
- ✅ Offline Disconnect & Reconnect `sync:request` Recovery
- ✅ Groups & Membership Authorization (`403` for non-members)
- ✅ Media Upload & Authorization (Anti-IDOR `403` for non-members)
- ✅ Multi-Device Sessions & Individual Session Revocation (`401` after logout)
- ✅ Security (`401` on unauthenticated & invalid JWT)
**Result: 11/11 PASSED**

## 2. Live Browser Verification (`https://realtime-web-flax.vercel.app`)
- Registered synthetic test account `live_qa_web` (`POST /api/v1/auth/register` -> `201`, CORS `access-control-allow-origin: https://realtime-web-flax.vercel.app`).
- Loaded `GET /api/v1/conversations` -> `200`.
- Socket.IO connected with zero `"Failed to fetch"` or console errors.

## 3. Android Device Testing
- **NOT TESTED** — No physical Android device or emulator (`adb`) attached to host.
