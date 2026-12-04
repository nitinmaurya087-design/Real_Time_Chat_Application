# Privacy Policy — REALTIME (Draft for Legal Review)

**Effective Date:** 2026-12-04

## 1. Data We Collect
- **Account Information:** Username, display name, email address, and Argon2id-hashed password.
- **Messages & Media:** Messages, attachments, and delivery receipts stored in PostgreSQL / object storage to enable multi-device synchronization and offline recovery.
- **Device Metadata:** Device name, platform (`WEB` / `ANDROID`), and optional push notification token.

## 2. Privacy Controls
Users can configure visibility of Last Seen, Avatar, About/Bio, and Read Receipts in Settings, block other users, or permanently delete their account (`DELETE /api/v1/auth/account`), which anonymizes PII and revokes all active sessions.

## 3. Contact
For privacy or data deletion inquiries, contact the platform administrator before public launch.
