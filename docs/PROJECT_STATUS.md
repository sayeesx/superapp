# Project Status — Sutra Super App MVP

**Last Updated:** 2026-12-16  
**Overall Status:** Investor-Reviewable MVP Complete (`SANDBOX` / `DEMO` / `DEEPLINK` Transparent Modes)

## Milestone Tracker

| Phase | Status | Verification Evidence |
| --- | --- | --- |
| Phase 1: Foundation & Living Docs | `DONE` | Monorepo, strict TS, Docker Postgres 16 + Redis 7, CI pipeline, 4 living docs + security/deployment guides. |
| Phase 2: Shared Packages (`design-system`, `contracts`, `provider-sdk`) | `DONE` | Built & strict typechecked; 10/10 Vitest unit tests passing. |
| Phase 3: Core Backend, Database & Worker | `DONE` | 19-table Prisma schema, SQL migration `20261216180449_init`, seeded data, NestJS `/v1` + OpenAPI `/v1/docs`, BullMQ worker running against Redis 7. |
| Phase 4: Booking State Machine, Payments & Failure Paths | `DONE` | 7/7 Supertest integration tests passing against live Postgres (idempotency, HMAC signature rejection, quote expiry, price change, timeout -> reconciliation -> webhook dedupe, provider fail -> auto refund, Admin RBAC & audit logs). |
| Phase 5: Customer Web App (`apps/web`) | `DONE` | Next.js 15 App Router production build (13 routes) passing; live `200 OK` on all routes; EN/HI/ML localisation; live booking confirmed (`STR-MXQGCOJV-9CBE` / `SBXBUS7D34B8`). |
| Phase 6: Admin Console (`apps/admin`) & Mobile App (`apps/mobile`) | `DONE` | Admin console production build passing & serving `200 OK` on port `3101`; Expo React Native app strict typecheck passing with shared tokens/contracts. |
| Phase 7: Security, Deployment & Final Engineering Report | `DONE` | `docs/SECURITY_REVIEW.md`, `docs/DEPLOYMENT.md`, `infra/Dockerfile.api`, `infra/Dockerfile.web`, `.github/workflows/ci.yml`. |

## External Partner Credential Blockers (Honest Status)
- **Live partner keys not yet provisioned:** ONDC Buyer NP signing keys, B2B Bus/Hotel/Flight GDS production keys, Razorpay live merchant keys, Google Maps Platform key, DLT SMS OTP sender ID, and IRCTC PSP licence.
- Every category clearly labels its actual integration mode (`SANDBOX`, `DEMO`, `DEEPLINK`, `UNAVAILABLE`) across the API, Customer Web, Mobile App, and Admin Console.
