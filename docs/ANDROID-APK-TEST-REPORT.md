# Android APK & EAS Build Report — REALTIME

**Date:** 2026-12-03  
**Expo Account:** `nit3iitr`  
**EAS Project:** `@nit3iitr/realtime-messaging` (`97f0db65-5811-4738-b51d-0cd399297cf4`)  
**Android Package:** `com.realtime.messaging`  
**Build Profile:** `preview` (`apk`)  
**EAS Build ID:** `ce913580-2f66-4f76-9b2f-8def304e898b`  
**Build Status:** **COMPLETE (`FINISHED`)**  
**APK Download URL:** `https://expo.dev/artifacts/eas/0AJ8KvaLzEZRdIb6H34RrVIiVWEseUmyFTWTE9CfPjE.apk`

## Verification Summary
- **TypeScript Check (`npm run typecheck --workspace=@realtime/mobile`):** **TESTED (PASS)** after WhatsApp-inspired UI redesign (avatars, filter chips, reply-on-long-press, read/delivered checkmarks, dark/light theme, hardware back button, `expo-secure-store`).
- **EAS Cloud Build:** **COMPLETE** — generated signed `.apk` artifact.
- **Production Backend URL Wiring:** **PENDING** — Once Render backend is deployed, set `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_SOCKET_URL` in EAS and rebuild `preview` APK so the installed app points to the live Render URL instead of `10.0.2.2:4000`.
- **Physical Android Device Testing:** **PENDING** (no physical Android device connected to host).
