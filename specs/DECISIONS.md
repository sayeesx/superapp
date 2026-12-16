# Architecture Decision Records

## ADR-001: Modular monolith first
Status: Accepted (Implemented in `apps/api` + `apps/worker`).
Decision: Start with a modular monolith and separate worker process.
Reason: Small team, faster iteration, simpler operations. Extract services only with evidence.

## ADR-002: TypeScript-first stack
Status: Accepted (Implemented across 8 workspaces with strict mode).
Decision: TypeScript across web, mobile and backend.
Reason: Shared contracts and reduced context switching.

## ADR-003: Provider adapters
Status: Accepted (Implemented in `packages/provider-sdk`).
Decision: All external providers integrate through typed adapters and capability registry.
Reason: Avoid provider-specific logic leaking into product UI and booking core.

## ADR-004: Honest integration modes
Status: Accepted (Implemented in DB `provider_integrations`, API, Web, Admin, and Mobile).
Decision: Expose LIVE_PARTNER, SANDBOX, DEMO, DEEPLINK and UNAVAILABLE.
Reason: Prevent false claims and protect investor/customer trust.

## ADR-005: Booking state machine
Status: Accepted (Implemented in `packages/contracts` + `apps/api` + `apps/worker`).
Decision: Persist state transitions and reconcile provider/payment outcomes.
Reason: Payment and booking confirmation are separate distributed-system events.

See `docs/ARCHITECTURE_DECISIONS.md` for ADR-006 through ADR-008.
