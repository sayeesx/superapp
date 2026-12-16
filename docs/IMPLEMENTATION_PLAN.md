# Implementation Plan — Sutra Super App MVP

## 1. Repository Audit Summary

**Audit Date:** 2026-12-16  
**Repository State at Start:** Greenfield blueprint containing `README.md`, `AGENTS.md`, `agent-task-manifest.json`, 9 specification documents in `specs/`, and 13 specialist skill documents in `skills/`. No application source code, database schema, or CI pipelines existed yet.

**Local Runtime Verification:**
- Node.js `v22.19.0`, npm `v10.9.3`, Docker `v29.10.2` (daemon active), Git `v2.49.0`.
- Dedicated local ports allocated to avoid collisions with existing containers on the host:
  - PostgreSQL 16: `localhost:5442`
  - Redis 7: `localhost:6382`
  - NestJS API (`apps/api`): `http://localhost:4100` (base path `/v1`, OpenAPI `/v1/docs`)
  - Customer Web (`apps/web`): `http://localhost:3100`
  - Admin Console (`apps/admin`): `http://localhost:3101`
  - Customer Mobile (`apps/mobile`): Expo Router (`8081`)

## 2. Brand Identity

- **Brand Name:** **Sutra** (*सूत्र / സൂത്ര*) — original Indian consumer brand unifying everyday mobility, travel, food, entertainment, public transit, and shopping.
- **Visual Language:** Warm ivory canvas (`#FAF8F5`), deep ink (`#141311`), terracotta-vermilion brand accent (`#C84B28`), emerald confirmation (`#147A53`), amber caution (`#B96B08`), slate indigo info (`#2B4C8C`). Zero imitation of Careem, Uber, Swiggy, or DoorDash trade dress.
- **Typography:** Plus Jakarta Sans (display/headings), Inter (UI/body), Noto Sans Devanagari and Noto Sans Malayalam fallbacks, strict `tabular-nums` for all INR prices, ETAs, and schedules.

## 3. Monorepo Layout

```text
superapp-investor-mvp/
├── apps/
│   ├── api/                 # NestJS modular monolith API (/v1, OpenAPI, Prisma)
│   ├── worker/              # BullMQ async worker (outbox, webhooks, reconciliation)
│   ├── web/                 # Next.js App Router customer web app
│   ├── admin/               # Next.js App Router internal operations console
│   └── mobile/              # Expo React Native + Expo Router mobile app
├── packages/
│   ├── design-system/       # Central design tokens, typography, CSS vars, Tailwind preset
│   ├── contracts/           # Shared Zod schemas, API DTOs, booking state machine rules
│   └── provider-sdk/        # Typed provider adapters, capabilities, comparison engine
├── infra/
│   ├── docker-compose.yml   # PostgreSQL 16 + Redis 7 + healthchecks
│   ├── Dockerfile.api       # Production multi-stage API container
│   └── Dockerfile.web       # Production multi-stage Next.js container
├── docs/                    # Living architecture, status, integration, security & deploy docs
├── specs/                   # Original blueprint specifications
├── skills/                  # Specialist engineering guidelines
└── .github/workflows/ci.yml # Lint, typecheck, unit/integration tests, build verification
```

## 4. Phased Delivery Plan & Acceptance Criteria

| Phase | Scope | Acceptance Criteria |
| --- | --- | --- |
| **Phase 1: Foundation** | Monorepo, npm workspaces, strict TypeScript, Docker Postgres+Redis, CI workflow, living docs, `@sutra/design-system`, `@sutra/contracts`, `@sutra/provider-sdk`. | Workspace installs cleanly; shared packages build & pass unit tests; Docker DB & Redis healthy. |
| **Phase 2: Core Backend & DB** | Prisma schema (18 relational tables), SQL migrations, seed data, NestJS modular monolith (17 domain modules), JWT+OTP auth, RBAC, AES-256-GCM payload encryption, OpenAPI docs. | Migrations apply cleanly; `/v1/health` and `/v1/docs` live; auth/RBAC enforced server-side. |
| **Phase 3: Provider & Comparison Engine** | Typed adapters (`SANDBOX`, `DEMO`, `DEEPLINK`, `UNAVAILABLE`), ONDC/Bus/Hotel sandbox adapters, terms-compliant ride comparison engine, failure simulators (timeout, price change, expiry). | Comparison strictly excludes non-permitted providers; capability flags drive UI; failure modes deterministic. |
| **Phase 4: Booking State Machine & Payments** | 15-state booking orchestrator, idempotency keys, server-side quote revalidation, Razorpay-compatible HMAC-verified test gateway, webhook dedupe, reconciliation, cancellations & refunds, BullMQ worker. | Payment success never auto-confirms booking; provider failure triggers `PENDING_RECONCILIATION` + refund; duplicate requests safe. |
| **Phase 5: Customer Web App** | Next.js App Router customer experience: Home, Global Search, Mobility, Travel (Bus/Hotel/Flight/Train), Food, Entertainment, Transit, Shopping, Booking Wallet, Profile, EN/HI/ML localisation, Motion animations. | All flows connected to live API; zero inert buttons; loading/empty/error/offline states; WCAG 2.2 AA basics. |
| **Phase 6: Admin Console & Mobile App** | Dedicated Admin Console (`apps/admin`) with RBAC, provider health, booking timelines, refunds, support cases, feature flags, immutable audit logs. Expo React Native app (`apps/mobile`) sharing contracts & tokens. | Admin cannot silently mutate confirmed records; mobile typechecks and renders real API flows. |
| **Phase 7: Hardening & QA** | Unit tests, Supertest API integration tests (happy & failure paths), Playwright E2E browser verification, security & deployment docs, final investor engineering report. | All automated tests pass with zero skipped/hidden failures; live screenshots/logs verified. |

## 5. Highest-Risk Dependencies & Mitigations

1. **External Provider Commercial Credentials (ONDC, RedBus, Amadeus/TBO, Uber/Ola, Swiggy, BookMyShow, IRCTC):**
   - *Risk:* Live/sandbox API keys require executed B2B agreements, ONDC NP certification, or IRCTC PSP onboarding.
   - *Mitigation:* Implement production-grade typed adapters with real HTTP + signing hooks ready for env credentials, backed by deterministic `SANDBOX` / `DEMO` simulators and clearly labelled `DEEPLINK` handoffs. Never misrepresent demo/sandbox inventory as `LIVE_PARTNER`.
2. **Payment-to-Provider Confirmation Split (Distributed Failure):**
   - *Risk:* Customer payment succeeds while provider confirmation times out or fails.
   - *Mitigation:* Explicit `PAYMENT_PENDING -> PROVIDER_PENDING -> CONFIRMED | PENDING_RECONCILIATION` state machine, transactional outbox, idempotency keys, and automated refund initiation on unrecoverable provider failure.
3. **Ride Comparison Terms Compliance:**
   - *Risk:* Uber/Ola API terms restrict competitive side-by-side price comparison without written consent.
   - *Mitigation:* Provider registry enforces `allowsCompetitiveComparison: boolean` server-side inside `ComparisonEngine`; non-permitted providers are rendered as separate clearly-labelled external deep-link cards, never mixed into comparative ranking.
4. **Regulatory & RBI Payment Aggregator Compliance:**
   - *Risk:* Holding customer funds or describing a booking ledger as a stored-value wallet triggers RBI PPI/PA licensing.
   - *Mitigation:* Use external gateway checkout (Razorpay-compatible flow), store zero raw card/UPI credentials, and label customer booking records as "Booking Vault / My Bookings" (never a stored-value money wallet). Flag full legal review before production launch.
