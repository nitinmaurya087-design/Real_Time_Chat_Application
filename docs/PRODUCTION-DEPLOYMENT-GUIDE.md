# Production Deployment Guide — REALTIME

## 1. Backend & Managed PostgreSQL (Render)
A ready-to-deploy Render Blueprint is included at `render.yaml`.
1. Sign in to [Render Dashboard](https://dashboard.render.com/) -> **New** -> **Blueprint**.
2. Connect GitHub repository `nitinmaurya087-design/Real_Time_Chat_Application` (`main` branch).
3. Render will provision:
   - `realtime-db` (Managed PostgreSQL 16)
   - `realtime-api` (Node.js Web Service with persistent WebSockets, `/health` check, and `npx prisma migrate deploy` on boot)
4. Set `WEB_ORIGIN` on `realtime-api` to `https://realtime-web-flax.vercel.app`.
5. Verify `https://<your-render-service>.onrender.com/health` and `/api/v1/ready` return `200 OK`.

## 2. Web Frontend (Vercel)
Already deployed to Vercel project `realtime-web` (`https://realtime-web-flax.vercel.app`).
Once `realtime-api` is live on Render:
1. In Vercel Dashboard -> `realtime-web` -> **Settings** -> **Environment Variables**:
   - `VITE_API_URL` = `https://<your-render-service>.onrender.com/api/v1`
   - `VITE_SOCKET_URL` = `https://<your-render-service>.onrender.com`
2. Trigger a production redeploy (`vercel deploy --prod --yes` or from Vercel Dashboard).

## 3. Android APK (Expo EAS)
Project linked to `@nit3iitr/realtime-messaging` (`97f0db65-5811-4738-b51d-0cd399297cf4`).
Once `realtime-api` is live on Render:
1. Set `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_SOCKET_URL` in EAS environment (`preview` & `production`).
2. Run `cd apps/mobile && npx eas-cli build --platform android --profile preview`.
