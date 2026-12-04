# REALTIME — Remaining Blockers & Exact Manual Actions

## 1. Render Backend & PostgreSQL (`BLOCKED`)
Render CLI/API authentication is not present on this machine, and Render free tier allows only 1 active free PostgreSQL database per workspace.

**Exact Steps in Render Dashboard:**
1. Open `https://dashboard.render.com/` and sign in.
2. Click **New +** -> **Blueprint**.
3. Select repository `nitinmaurya087-design/Real_Time_Chat_Application`, branch `main` (`render.yaml`).
4. If Render reports *"cannot have more than one active free tier database"*:
   - Option A (Free, no data deleted): Create a free PostgreSQL database on [Neon](https://neon.tech) or [Supabase](https://supabase.com), then in Render click **New +** -> **Web Service** -> connect `nitinmaurya087-design/Real_Time_Chat_Application` (`main`), copy the build/start commands from `render.yaml`, and paste your `DATABASE_URL` in Render **Environment**.
   - Option B: Reuse your existing Render Postgres database by creating a new database inside it or upgrading the plan (only with your approval).
5. Confirm `WEB_ORIGIN` is set to `https://realtime-web-flax.vercel.app`.
6. Once deployed, share the Render service URL (e.g. `https://realtime-api-xxxx.onrender.com`) so we can immediately wire Vercel, run `prod-smoke-test.mjs` against production, and rebuild the production Android APK.

## 2. Optional External Credentials (`BLOCKED` / `NEEDS MY APPROVAL`)
- **Email:** `EMAIL_PROVIDER`, SMTP/Resend credentials.
- **Push:** `PUSH_PROVIDER=fcm`, `PUSH_CREDENTIALS` (Firebase service account).
- **Cloud Storage:** `STORAGE_PROVIDER=s3`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`.
- **TURN Relay:** `VITE_TURN_URL`, `VITE_TURN_USER`, `VITE_TURN_PASS`.
