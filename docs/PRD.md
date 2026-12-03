# Product Requirements Document (PRD) — REALTIME

## 1. Product Overview
**REALTIME** is an independent, WhatsApp-inspired real-time messaging platform with original branding, original UI, and a shared backend infrastructure supporting both a responsive Web application and an Android mobile application.

## 2. Primary Outcome
A user can register once, sign in on Web and Android with the same account, discover another user, start a one-to-one or group conversation, exchange persistent real-time messages, see delivery/read receipts, share media and voice notes, and retrieve full history after reconnecting.

## 3. Core Principles
1. **Reliable messaging before feature breadth:** Messages are persisted in PostgreSQL before server acknowledgement.
2. **One source of truth:** Backend + PostgreSQL is authoritative for identity, membership, messages, and receipts.
3. **Offline-first recovery:** Cursor-based synchronization on reconnect recovers all missed events and messages.
4. **Secure by default:** Argon2id password hashing, JWT access tokens, rotating hashed refresh tokens, strict resource authorization (anti-IDOR), rate limiting, and zero secret leaks.
5. **Original Identity:** Clean, modern, accessible UI with light and dark themes; zero WhatsApp branding or proprietary assets.

## 4. Target Platforms
- **Web:** Responsive React + TypeScript + Tailwind CSS application (desktop, tablet, mobile browsers).
- **Android:** React Native + Expo + TypeScript application with secure device storage and multi-device sync.
- **Backend:** Node.js + Express + TypeScript + Prisma + PostgreSQL + Socket.IO.
