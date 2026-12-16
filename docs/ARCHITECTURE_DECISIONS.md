# Architecture Decision Records — Sutra Super App

This document extends `specs/DECISIONS.md` with concrete implementation decisions made during execution.

## ADR-001: Modular Monolith + Dedicated Worker Process
- **Status:** Accepted
- **Decision:** Run `apps/api` (NestJS modular monolith) and `apps/worker` (BullMQ worker) from one TypeScript monorepo backed by PostgreSQL 16 and Redis 7.
- **Consequences:** Single transactional boundary for bookings, payments, events, and outbox rows; zero premature microservice/Kubernetes overhead; clean domain module boundaries allow future extraction if scale demands.

## ADR-002: TypeScript Strict Mode & Shared Contract Packages
- **Status:** Accepted
- **Decision:** Enforce TypeScript `strict: true` across all apps and packages. Share Zod schemas (`@sutra/contracts`), design tokens (`@sutra/design-system`), and provider SDK interfaces (`@sutra/provider-sdk`) across API, Worker, Web, Admin, and Mobile.
- **Consequences:** Single source of truth for validation at system boundaries; eliminates client-server type drift.

## ADR-003: npm Workspaces on Windows/CI Portability
- **Status:** Accepted
- **Decision:** Use native `npm` workspaces (`npm 10.x` bundled with Node 22) rather than requiring global `pnpm` installation.
- **Consequences:** Works identically on Windows developer environments (without elevated execution policy changes) and GitHub Actions Linux runners.

## ADR-004: Honest Provider Integration Modes & Capability Registry
- **Status:** Accepted
- **Decision:** Every provider integration is persisted in `provider_integrations` with an explicit `mode` (`LIVE_PARTNER | SANDBOX | DEMO | DEEPLINK | UNAVAILABLE`) and typed capability flags (`search`, `quote`, `revalidate`, `book`, `cancel`, `webhook`, `allowsCompetitiveComparison`, `supportsHostedCheckout`).
- **Consequences:** UI renders transparent mode badges and fulfilment ownership notices; `ComparisonEngine` enforces legal comparison permissions server-side.

## ADR-005: Booking State Machine with Transactional Outbox & Reconciliation
- **Status:** Accepted
- **Decision:** Bookings transition strictly through validated server-side state rules (`DRAFT -> QUOTED -> REVALIDATING -> PAYMENT_PENDING -> PROVIDER_PENDING -> CONFIRMED`, plus `QUOTE_EXPIRED`, `PAYMENT_FAILED`, `PROVIDER_FAILED`, `PENDING_RECONCILIATION`, `CANCEL_REQUESTED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED`, `EXPIRED`). Every transition appends an immutable `booking_events` record and an `outbox_events` entry inside the same PostgreSQL transaction.
- **Consequences:** Payment capture never directly sets `CONFIRMED`. Provider timeouts or failures transition deterministically to `PENDING_RECONCILIATION` or `PROVIDER_FAILED` with automated refund orchestration.

## ADR-006: Integer Minor Units (Paise) & AES-256-GCM Encrypted Payloads
- **Status:** Accepted
- **Decision:** Store all monetary values as integer `amountMinor` (paise for INR) + ISO `currency` (`INR`). Encrypt sensitive traveller/booking payloads (`bookingPayloadEncrypted`) using AES-256-GCM with per-record random IV and auth tag before database write.
- **Consequences:** Zero floating-point rounding drift; PII inside booking snapshots is protected at rest.

## ADR-007: Distinct Brand & Multi-Script Typography
- **Status:** Accepted
- **Decision:** Adopt **Sutra** brand identity with Plus Jakarta Sans + Inter + Noto Sans Devanagari + Noto Sans Malayalam, `tabular-nums` on all prices/timings, and CSS custom properties generated from `@sutra/design-system`.
- **Consequences:** Consumer-grade visual polish across English, Hindi, and Malayalam without copying proprietary trade dress.

## ADR-008: Dedicated Admin Console & Immutable Audit Trail
- **Status:** Accepted
- **Decision:** Deploy `apps/admin` as a separate Next.js application targeting `/v1/admin/*` routes gated by `ADMIN`/`SUPPORT` roles. Confirmed bookings and verified payments cannot be silently edited; operational actions write append-only rows to `audit_logs`.
- **Consequences:** Clear privilege separation and investor/regulator-grade auditability.
