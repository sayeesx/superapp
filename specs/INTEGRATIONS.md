# Provider Integration and Commercial Access Plan

## Core rule
Technical feasibility is not permission. Each provider integration requires documented access rights, permitted use cases, branding rules, geographic scope, rate limits, data retention terms, support responsibilities and commercial terms.

## Provider capability registry
Record per provider:
- Legal provider name and partner contact.
- Contract status and effective dates.
- API documentation/version.
- Allowed categories and geography.
- Search/quote/booking/cancel/refund capabilities.
- Whether competitive comparison is permitted.
- Whether customer checkout may be hosted by this platform.
- Branding and attribution requirements.
- Webhook authentication.
- SLA, rate limits and support escalation.
- Production certification status.

## Integration modes
`LIVE_PARTNER`, `SANDBOX`, `DEMO`, `DEEPLINK`, `UNAVAILABLE`.

## Ride comparison
Do not compare providers using data sources whose terms prohibit competitive comparison. A ride result must include vehicle class, fare type, quote time, expiry, pickup ETA, estimated duration and inclusions where supplied. Mark estimates separately from upfront fares. Compare only like-for-like categories.

## Initial outreach targets
- ONDC: investigate buyer network participant requirements and eligible categories.
- Bus and hotel B2B distributors: request API, commercial and production onboarding documents.
- Uber/Ola/Rapido: request written permission for intended fare display, comparison, booking and deep-link use.
- Swiggy: request current developer programme production terms and permitted presentation/checkout model.
- BookMyShow and event ticketing: seek commercial distribution agreement.
- IRCTC: investigate authorised routes; do not scrape or impersonate an authorised agent.

## Integration acceptance checklist
- Written permission and executed agreement.
- Sandbox credentials.
- Successful search and quote tests.
- Booking and cancellation tests.
- Webhook signature validation.
- Refund and reconciliation tests.
- Rate-limit and outage behaviour.
- Provider attribution approved.
- Production credentials and certification.
- Monitoring, escalation and rollback plan.
