# Technical Architecture

## 1. Architecture choice
Start with a modular monolith. Deploy web, API and background worker as separate processes from a shared codebase where useful. Extract services only when scale, team ownership or reliability requires it.

## 2. Suggested monorepo
- `apps/mobile` — Expo React Native app.
- `apps/web` — Next.js customer web.
- `apps/admin` — admin console, separate route/app and stricter access.
- `apps/api` — NestJS API.
- `apps/worker` — background jobs and webhook processing.
- `packages/design-system` — tokens and shared UI primitives.
- `packages/contracts` — Zod schemas, DTOs and generated API types.
- `packages/provider-sdk` — provider adapter interfaces and common types.
- `packages/config` — lint, TypeScript and test configuration.
- `infra` — Docker, CI, deployment and monitoring configuration.
- `docs` — operational and partner documentation.

Use pnpm workspaces and Turborepo if the team benefits from task caching. Do not force shared UI components where web and native semantics differ.

## 3. Domain modules
- Identity and access.
- Customer profile and preferences.
- Catalogue and service taxonomy.
- Search and discovery.
- Provider registry and capabilities.
- Quotes and comparison.
- Booking orchestration.
- Payments and reconciliation.
- Refunds and cancellations.
- Booking wallet.
- Notifications.
- Support.
- Promotions and loyalty (later).
- Admin and audit.

## 4. Provider adapter contract
Every provider adapter should expose capability metadata and operations supported by that provider:
- `search()`
- `getQuote()` / `revalidateQuote()`
- `createBooking()`
- `getBooking()`
- `cancelBooking()` where permitted
- `handleWebhook()` where supported

Not all adapters implement every method. Capabilities must be declared, not assumed. Use typed `NotSupported` responses.

## 5. Booking orchestration
Recommended states:
`DRAFT -> QUOTED -> REVALIDATING -> PAYMENT_PENDING -> PROVIDER_PENDING -> CONFIRMED`
Failure/side states:
`QUOTE_EXPIRED`, `PAYMENT_FAILED`, `PROVIDER_FAILED`, `PENDING_RECONCILIATION`, `CANCEL_REQUESTED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED`, `EXPIRED`.

State transitions must be validated server-side. Persist each transition with actor, timestamp, source and correlation ID.

## 6. Reliability
- Idempotency key on booking creation and payment initiation.
- Transactional outbox for reliable background events.
- Retry transient errors with bounded exponential backoff and jitter.
- Do not retry non-idempotent provider calls unless provider supports idempotency or status lookup.
- Circuit breakers and provider-specific timeouts.
- Dead-letter queue for failed jobs.
- Scheduled reconciliation for uncertain payment/booking outcomes.
- Cache search results only within provider quote/availability rules; never treat stale cache as confirmed inventory.

## 7. Data flow
Client -> API -> domain service -> provider adapter -> external provider.
Webhook -> signature verification -> event dedupe -> state transition -> outbox -> notification.
Payment gateway callback -> signature verification -> payment ledger -> reconciliation -> booking orchestration.

## 8. Deployment
- Separate dev, staging and production environments.
- Managed PostgreSQL with point-in-time recovery.
- Managed Redis or equivalent.
- Object storage with private buckets and signed URLs.
- Secret manager.
- WAF/rate limiting and TLS.
- Central logs, metrics, traces and alerting.
- Automated database backups and restore drills.
- Blue/green or rolling deployment with rollback.

## 9. Stack recommendation
- Mobile: Expo React Native, TypeScript, React Navigation or Expo Router, Reanimated.
- Web: Next.js App Router, TypeScript, Tailwind, accessible component primitives.
- API: NestJS, REST, OpenAPI, Zod/class-validator with consistent boundary validation.
- DB: PostgreSQL, Prisma; use SQL migrations and review generated SQL for critical paths.
- Cache/queue: Redis + BullMQ.
- Tests: Vitest/Jest, Supertest, Playwright, Maestro.
- Observability: OpenTelemetry, Sentry, structured logs.
- CI: GitHub Actions.
