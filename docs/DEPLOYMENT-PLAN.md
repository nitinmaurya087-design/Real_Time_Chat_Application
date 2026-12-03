# Deployment Plan — REALTIME

## 1. Local Development
- **Database:** Local PostgreSQL 16 (`realtime` database) or `infra/docker-compose.yml`.
- **API + Socket.IO:** `npm run dev --workspace=@realtime/api` (`http://localhost:4000`).
- **Web App:** `npm run dev --workspace=@realtime/web` (`http://localhost:5173`).
- **Mobile App:** `npm run start --workspace=@realtime/mobile` (Expo Go / Android Emulator).

## 2. Production Architecture
- **Web (`apps/web`):** Deploy to Vercel or any static/edge CDN (`VITE_API_URL`, `VITE_SOCKET_URL`).
- **API + Socket.IO (`apps/api`):** Must be deployed to a persistent Node.js host supporting long-lived WebSocket connections (e.g., Railway, Render, Fly.io, AWS ECS/EC2) — NOT serverless functions.
- **Database:** Managed PostgreSQL with automated daily backups and `prisma migrate deploy` in CI/CD.
- **Object Storage:** S3-compatible bucket (AWS S3 / Cloudflare R2) or Cloudinary via `STORAGE_PROVIDER=s3` adapter.
- **Android (`apps/mobile`):** Expo EAS Build (`eas.json` configured for `development`, `preview` APK, and `production` AAB).

## 3. Environment Checklist
See `.env.example` for all required environment variables. Secrets are never committed to Git.
