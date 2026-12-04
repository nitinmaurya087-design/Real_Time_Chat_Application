# REALTIME — Environment Setup Guide

## 1. Render Backend (`realtime-api`)
- `NODE_ENV=production`
- `DATABASE_URL=<Managed PostgreSQL connection string>`
- `JWT_ACCESS_SECRET=<32+ char random secret>`
- `JWT_REFRESH_SECRET=<32+ char random secret>`
- `WEB_ORIGIN=https://realtime-web-flax.vercel.app`
- `STORAGE_PROVIDER=local` (or `s3` with `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`)
- `EMAIL_PROVIDER=dev-console` (or SMTP/Resend when configured)
- `PUSH_PROVIDER=unconfigured` (or `fcm` with `PUSH_CREDENTIALS`)

## 2. Vercel Web (`realtime-web`)
- `VITE_API_URL=https://<your-render-service>.onrender.com/api/v1`
- `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`
- Optional WebRTC: `VITE_STUN_URL`, `VITE_TURN_URL`, `VITE_TURN_USER`, `VITE_TURN_PASS`

## 3. Expo EAS (`@nit3iitr/realtime-messaging`)
- `EXPO_PUBLIC_API_URL=https://<your-render-service>.onrender.com/api/v1`
- `EXPO_PUBLIC_SOCKET_URL=https://<your-render-service>.onrender.com`
