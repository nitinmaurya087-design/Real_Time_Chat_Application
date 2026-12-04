# REALTIME — Production Blockers

| Blocker ID | Component | Exact Cause | Impact | Resolution |
| :--- | :--- | :--- | :--- | :--- |
| **BLK-01** | Render Backend + PostgreSQL | No Render CLI/API auth on host; Render free tier allows max 1 free Postgres DB per workspace (causing Blueprint DB provisioning failure if one already exists). | No live public API or Socket.IO server; Vercel Web shows `"Failed to fetch"`. | Deploy `render.yaml` on Render Dashboard (or use Neon/Supabase `DATABASE_URL` + Render Web Service). |
| **BLK-02** | Vercel Environment Variables | `VITE_API_URL` and `VITE_SOCKET_URL` are not set on Vercel `realtime-web`, causing fallback to `http://localhost:4000`. | Live site cannot reach backend. | Set `VITE_API_URL` and `VITE_SOCKET_URL` in Vercel Dashboard and redeploy. |
| **BLK-03** | `render.yaml` CORS Origin | `WEB_ORIGIN` in `render.yaml` was `https://realtime-web.vercel.app` instead of `https://realtime-web-flax.vercel.app`. | Browser CORS errors once Render is deployed. | Fixed in `render.yaml` (set to `https://realtime-web-flax.vercel.app`). |
| **BLK-04** | Android APK Backend URL | EAS build `ce913580` compiled without `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_SOCKET_URL`, defaulting to `10.0.2.2:4000`. | APK cannot connect from a real phone to production. | Set `EXPO_PUBLIC_API_URL` & `EXPO_PUBLIC_SOCKET_URL` in EAS after Render deploy and rebuild APK. |
| **BLK-05** | External Credentials (Email, FCM, S3/R2, TURN) | No SMTP, Firebase, S3/R2, or TURN credentials exist. | Real email delivery, background push, cloud media persistence, and NAT-relayed calls cannot run in prod. | Supply credentials in Render/EAS dashboards when ready to activate Phase 4/5/8. |
