# Super App — Investor-Grade MVP Blueprint

This repository package is the implementation brief for a multi-category Indian booking platform.

## Product thesis
One customer application for discovering, comparing, booking and managing services across multiple providers. The platform owns the customer experience and booking orchestration. Providers own their inventory, fulfilment and provider-side ticket/order issuance.

## Non-negotiable truth
A provider is **not live** merely because a logo or screen exists. Every integration must be labelled as one of:
- `LIVE_PARTNER`: production credentials, written permission, successful certification and monitored transactions.
- `SANDBOX`: provider sandbox or test credentials.
- `DEMO`: deterministic fixtures only; never presented as live inventory.
- `DEEPLINK`: opens an authorised provider destination; booking completion may occur outside this app.
- `UNAVAILABLE`: not currently supported.

Never fabricate fares, availability, ratings, ETAs, ticket confirmations, provider partnerships or payment success.

## How to use this package
1. Read `AGENTS.md`.
2. Read `specs/PRD.md`, `specs/ARCHITECTURE.md`, `specs/DATA_MODEL.md`, `specs/SECURITY.md`.
3. Read relevant skill files before implementing a workstream.
4. Implement vertical slices, not disconnected screens.
5. Keep provider credentials in secret management, never in source control.
6. Update `specs/DECISIONS.md` when a material architectural choice changes.

## Initial release scope
- Customer web app and Android/iOS app.
- Authentication and profile.
- Home/discovery.
- Search and category browsing.
- Provider-aware results.
- Ride comparison only for providers whose terms expressly permit competitive comparison.
- Travel search and booking orchestration.
- Booking wallet and booking details.
- Payment gateway integration in test mode first.
- Notifications.
- Admin operations console.
- Integration status and demo-mode transparency.
- Audit trail, observability, tests and CI.

## Explicitly out of scope for initial MVP
- Building a delivery fleet or driver network.
- Holding customer funds or operating an unlicensed wallet.
- Scraping private provider APIs or reverse engineering apps.
- Claiming all-India live coverage before provider availability is proven.
- Microservices, Kubernetes or event sourcing without demonstrated need.
