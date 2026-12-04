# REALTIME — Production Deployment Checklist

1. **Database (PostgreSQL 16):**
   - [ ] Provision managed PostgreSQL (Render `realtime-db`, Neon, or Supabase) without deleting existing data.
   - [ ] Verify `DATABASE_URL` includes `sslmode=require` in production.
2. **Backend (`apps/api` on Render):**
   - [ ] Deploy `render.yaml` Blueprint (or Node Web Service) from `main`.
   - [ ] Confirm `npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma` runs cleanly.
   - [ ] Confirm `GET https://<render-url>/health` and `GET https://<render-url>/api/v1/ready` return `200 OK`.
   - [ ] Confirm `WEB_ORIGIN=https://realtime-web-flax.vercel.app`.
3. **Web Frontend (`apps/web` on Vercel):**
   - [ ] Set `VITE_API_URL=https://<render-url>/api/v1` and `VITE_SOCKET_URL=https://<render-url>` in Vercel.
   - [ ] Redeploy `vercel deploy --prod --yes`.
   - [ ] Verify live registration, login, 1:1 chat, and Socket.IO on `https://realtime-web-flax.vercel.app`.
4. **Two-Account Live Smoke Test:**
   - [ ] Run `API_URL=https://<render-url>/api/v1 SOCKET_URL=https://<render-url> node scripts/prod-smoke-test.mjs`.
5. **Android APK (Expo EAS):**
   - [ ] Set `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_SOCKET_URL` in EAS and run `cd apps/mobile && npx eas-cli build --platform android --profile preview`.
