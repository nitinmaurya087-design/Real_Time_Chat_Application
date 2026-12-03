# System Architecture — REALTIME

## 1. Monorepo Layout (npm workspaces)
```text
realtime/
├── apps/
│   ├── api/          # Node.js + Express + Socket.IO + Prisma
│   ├── web/          # React + TypeScript + Vite + Tailwind CSS
│   └── mobile/       # React Native + Expo + TypeScript
├── packages/
│   ├── contracts/    # Shared TypeScript DTOs & Socket event contracts
│   └── validators/   # Shared Zod schemas for API & Socket payloads
├── docs/             # Architecture, ERD, API, Security, Test & Progress docs
└── infra/            # Docker Compose & deployment configs
```

## 2. High-Level Data Flow
```mermaid
flowchart TD
  U[User] --> W[Web App - React]
  U --> M[Android App - Expo]
  W --> API[Shared Node/Express API]
  M --> API
  W <--> RT[Socket.IO Gateway]
  M <--> RT
  API --> DB[(PostgreSQL via Prisma)]
  RT --> DB
  API --> OBJ[(Storage Adapter: Local / S3)]
  API -. optional scale .-> REDIS[(Redis Adapter)]
```

## 3. Core Architectural Invariants
1. **Authoritative Backend:** Client never generates authoritative message IDs, timestamps, or sequence numbers.
2. **Persist-Before-Ack:** `message:ack` is emitted only after PostgreSQL transaction commits.
3. **Idempotent Delivery:** `(conversationId, senderId, clientMessageId)` unique constraint prevents duplicate messages on retries.
4. **Zero-Trust Socket & REST:** Every REST route and Socket event derives `userId` from verified JWT and checks conversation membership / block status.
5. **Multi-Device Sync:** Users join user-specific rooms (`user:<userId>`) and conversation rooms (`conv:<conversationId>`), receiving real-time updates across all active Web & Android sessions.
