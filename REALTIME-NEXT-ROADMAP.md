# REALTIME — Production Deployment Checklist & Next Roadmap

## Immediate Launch Checklist (Phase 1)
- [x] `render.yaml` updated with exact Vercel origin `https://realtime-web-flax.vercel.app` and workspace-scoped API build command
- [x] `apps/web` updated so production builds never silently fail with generic `"Failed to fetch"`
- [ ] **Owner Action:** Provision `realtime-api` + PostgreSQL on Render (via `render.yaml` or external Neon/Supabase `DATABASE_URL`)
- [ ] **Owner Action:** Verify `https://<render-url>/health` and `https://<render-url>/api/v1/ready`
- [ ] **Owner Action:** Set `VITE_API_URL` & `VITE_SOCKET_URL` on Vercel (`realtime-web`) and redeploy
- [ ] Run `API_URL=https://<render-url>/api/v1 SOCKET_URL=https://<render-url> node scripts/prod-smoke-test.mjs`
- [ ] Set `EXPO_PUBLIC_API_URL` & `EXPO_PUBLIC_SOCKET_URL` on EAS and rebuild Android APK

## Next Implementation Roadmap (Phases 2–8)
1. **Phase 2–3 Parity (Mobile):** Add Group Create/Manage, Media Upload, Voice Notes, Reactions, Edit/Delete, and Block/Report to `apps/mobile`. Add Password Reset & Email Verification UI to `apps/web`.
2. **Phase 4 (WebRTC & Calls):** Implement `RTCPeerConnection` UI for Voice/Video calling + STUN/TURN config.
3. **Phase 5 (Storage & Push):** Implement S3/R2 adapter in `apps/api/src/lib/adapters.ts`, FCM push delivery, and Resend/SMTP email delivery.
4. **Phase 6–8 (Hardening & Scale):** Add message/upload rate limits, Redis Socket.IO adapter for horizontal scaling, Sentry/structured logging, and Play Store privacy policy/listing.
