# REALTIME — Remaining Blockers

1. **Physical Android Device QA (`NOT TESTED`):** No `adb` / Android emulator on host; install the production-connected APK from EAS build `53fdbf60-80c4-4db5-9d65-b5f535d3b793` on a physical Android phone.
2. **Optional External Providers (`BLOCKED` on credentials):**
   - Email (`EMAIL_PROVIDER`, SMTP/Resend credentials)
   - Push Notifications (`PUSH_PROVIDER=fcm`, `PUSH_CREDENTIALS`)
   - Cloud Object Storage (`STORAGE_PROVIDER=s3`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY` — note Render free tier uses ephemeral local disk for uploads until S3/R2 is configured)
   - WebRTC TURN Server (`VITE_TURN_URL`, `VITE_TURN_USER`, `VITE_TURN_PASS`)
