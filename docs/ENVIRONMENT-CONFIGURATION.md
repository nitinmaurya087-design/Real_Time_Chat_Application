# Production Environment Configuration — REALTIME

> Never commit `.env` or real secret values to Git.

## Backend (`apps/api` / Render)
| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | Yes | `production` |
| `PORT` | Yes | Server port (Render sets automatically, default `4000`) |
| `DATABASE_URL` | Yes | Managed PostgreSQL connection string (`sslmode=require`) |
| `JWT_ACCESS_SECRET` | Yes | Cryptographically random 32+ char secret (separate from refresh) |
| `JWT_REFRESH_SECRET` | Yes | Cryptographically random 32+ char secret (separate from access) |
| `WEB_ORIGIN` / `CORS_ORIGIN` | Yes | Exact production web origin(s), e.g. `https://realtime-web-flax.vercel.app` (no `*`) |
| `STORAGE_PROVIDER` | Yes | `local` or `s3` |
| `STORAGE_BUCKET` | If `s3` | S3 / Cloudflare R2 bucket name |
| `STORAGE_ACCESS_KEY` | If `s3` | S3 / R2 access key |
| `STORAGE_SECRET_KEY` | If `s3` | S3 / R2 secret key |
| `EMAIL_PROVIDER` | Optional | `dev-console` (default) or SMTP/Resend provider |
| `PUSH_PROVIDER` | Optional | `unconfigured` (default) or `fcm` |
| `PUSH_CREDENTIALS` | If `fcm` | Firebase service account JSON |

## Web Frontend (`apps/web` / Vercel)
| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `VITE_API_URL` | Yes | `https://<backend-domain>/api/v1` |
| `VITE_SOCKET_URL` | Yes | `https://<backend-domain>` |

## Android Mobile (`apps/mobile` / Expo EAS)
| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `EXPO_PUBLIC_API_URL` | Yes | `https://<backend-domain>/api/v1` |
| `EXPO_PUBLIC_SOCKET_URL` | Yes | `https://<backend-domain>` |
