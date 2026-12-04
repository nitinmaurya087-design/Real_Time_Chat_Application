# REALTIME — Final Technical & Public Product Audit

**Audit Date:** 2026-12-04  
**Repository:** `https://github.com/nitinmaurya087-design/Real_Time_Chat_Application` (`main`, Commit `7007d24`)  
**Live Web URL:** `https://realtime-web-flax.vercel.app` (`HTTP/2 200`, currently unlinked to a live backend)  
**EAS Android Build:** `ce913580-2f66-4f76-9b2f-8def304e898b` (`FINISHED`, APK generated)

---

## 1. Production Deployment Audit

### 1.1 Render & PostgreSQL Provisioning Diagnosis
- **File Inspected:** [render.yaml](file:///Users/nitinmaurya/Desktop/Whatapp/render.yaml)
- **Why Render Free PostgreSQL Provisioning Fails:**
  1. Render's free tier allows **at most 1 active `plan: free` PostgreSQL database per workspace/account**. If a free Postgres instance already exists in the Render workspace (even from an earlier project), importing a Blueprint with `databases: - name: realtime-db, plan: free` fails with a free-tier limit error.
  2. **Fix Without Deleting Existing Data:** Either (a) connect an external free PostgreSQL provider (e.g., Neon or Supabase) by setting `DATABASE_URL` on `realtime-api`, or (b) upgrade/reuse a Render PostgreSQL slot.
- **Additional `render.yaml` Bugs Found:**
  1. `WEB_ORIGIN` was set to `https://realtime-web.vercel.app` instead of the actual Vercel production URL `https://realtime-web-flax.vercel.app` (would block CORS in production).
  2. `buildCommand` ran `npm install --legacy-peer-deps` across the entire monorepo (including React Native/Expo), which is unnecessary for the API and risks exceeding Render's 512MB free-tier build memory. It should scope install to `@realtime/contracts`, `@realtime/validators`, and `@realtime/api`.

### 1.2 Vercel & Localhost Reference Audit
- **Vercel Env Check (`vercel env ls`):** Returned `No Environment Variables found for nitinmaurya087-designs-projects/realtime-web`.
- **Every Remaining `localhost` / `127.0.0.1` / `10.0.2.2` Reference:**
  1. [apps/web/src/lib/api.ts](file:///Users/nitinmaurya/Desktop/Whatapp/apps/web/src/lib/api.ts#L14): `import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1'` — causes `"Failed to fetch"` on Vercel when `VITE_API_URL` is unset.
  2. [apps/web/src/lib/socket.ts](file:///Users/nitinmaurya/Desktop/Whatapp/apps/web/src/lib/socket.ts#L4): `import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:4000'` — attempts WebSocket connection to `localhost` in production when `VITE_SOCKET_URL` is unset.
  3. [apps/mobile/src/api.ts](file:///Users/nitinmaurya/Desktop/Whatapp/apps/mobile/src/api.ts#L12-L13): `process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000/api/v1'` and `SOCKET_URL ?? 'http://10.0.2.2:4000'` — emulator-only fallback; must be overridden via EAS env vars for preview/production APKs.
  4. [apps/api/src/config/env.ts](file:///Users/nitinmaurya/Desktop/Whatapp/apps/api/src/config/env.ts#L14): `WEB_ORIGIN: z.string().default('http://localhost:5173')` — safe dev default; overridden by `WEB_ORIGIN` / `CORS_ORIGIN` in production.
  5. [apps/api/src/tests/integration.test.ts](file:///Users/nitinmaurya/Desktop/Whatapp/apps/api/src/tests/integration.test.ts#L69): `127.0.0.1` (test-only, expected).

## 2. Android Audit
- **Expo Config ([apps/mobile/app.json](file:///Users/nitinmaurya/Desktop/Whatapp/apps/mobile/app.json)):** Valid Android package `com.realtime.messaging`, scheme `realtime`, permissions (`INTERNET`, `RECORD_AUDIO`, `POST_NOTIFICATIONS`), linked to EAS project `97f0db65-5811-4738-b51d-0cd399297cf4`.
- **Secure Storage ([apps/mobile/src/api.ts](file:///Users/nitinmaurya/Desktop/Whatapp/apps/mobile/src/api.ts)):** Uses `expo-secure-store` (`getItemAsync`, `setItemAsync`, `deleteItemAsync`) for access & refresh tokens.
- **EAS Build Profiles ([apps/mobile/eas.json](file:///Users/nitinmaurya/Desktop/Whatapp/apps/mobile/eas.json)):** `preview` produces `.apk`, `production` produces `.aab`. Currently missing `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_SOCKET_URL` pointing to a live backend.
- **Android-Specific Gaps:**
  1. Currently built APK (`ce913580-2f66-4f76-9b2f-8def304e898b`) points to `10.0.2.2:4000` (must be rebuilt once Render backend URL is live).
  2. Mobile UI (`apps/mobile/src/App.tsx`) does not yet expose group creation, media attachment upload, message edit/delete, or emoji reactions (those exist on API + Web).
  3. Physical Android device testing has not been performed yet.
