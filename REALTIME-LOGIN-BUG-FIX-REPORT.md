# REALTIME — Login & Validation Bug Fix Report

- **Status:** **FIXED AND DEPLOYED** (Web deployed to Vercel; API pushed to `main` for Render deploy)
- **Root Cause:**
  1. `apps/api/src/lib/errors.ts` returned the generic string `"Invalid request payload"` for every `ZodError` without surfacing which field failed (e.g., `username` format, `password` min 8 chars, or `identifier`).
  2. `apps/web/src/components/AuthView.tsx` passed `navigator.platform` un-trimmed/un-bounded into `deviceName` and did not trim `identifier`/`username`/`email` before validation.
- **Fixes Applied:**
  - `apps/api/src/lib/errors.ts`: Formats `ZodError` `message` as `${field}: ${issue.message}` while preserving `details: err.flatten()`.
  - `apps/web/src/components/AuthView.tsx`: Trims `identifier`, `username`, `displayName`, `email`, bounds `deviceName` to `<= 80` chars, and adds show/hide password + confirm password validation.
  - `apps/api/src/app.ts`: Added `GET /` returning safe JSON service info and a JSON 404 handler (`NOT_FOUND`) replacing Express's default HTML `Cannot GET /`.
