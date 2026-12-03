# Engineering Workflow — REALTIME

## Development Lifecycle
1. **Plan & Contract:** Define shared DTOs in `packages/contracts` and Zod schemas in `packages/validators`.
2. **Schema & Migration:** Update `apps/api/prisma/schema.prisma` and run `npx prisma migrate dev`.
3. **Backend Service & Routes:** Implement modular service, REST controller under `/api/v1`, and Socket.IO handler.
4. **Automated Tests:** Write and run unit, API integration, and Socket.IO tests (`vitest` + `supertest` + `socket.io-client`).
5. **Frontend & Mobile Integration:** Implement UI in `apps/web` and `apps/mobile` using shared contracts.
6. **Verification:** Run `typecheck`, `lint`, `test`, and `build` across workspaces.
7. **Documentation & Commit:** Update `docs/PROGRESS-REPORT.md` and `docs/CHANGELOG.md`, then commit with conventional commit messages.
