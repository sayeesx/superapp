# Instructions for AI coding agents

You are implementing an investor-reviewable, production-architecture MVP for an Indian multi-provider booking platform.

## Operating rules
1. Plan before coding. Inspect the existing repository, identify its stack and preserve working conventions unless there is a documented reason to change them.
2. Do not overwrite or delete existing user work without explicit approval.
3. Read the relevant files in `/skills` and `/specs` before each workstream.
4. Build complete vertical slices: UI, API, persistence, validation, tests, analytics and error states.
5. Prefer a modular monolith with clear domain boundaries. Do not create microservices prematurely.
6. TypeScript strict mode. Avoid `any`; explain unavoidable exceptions.
7. Validate all external input at system boundaries. Use shared schemas where possible.
8. Never trust client-supplied price, fare, provider status, booking status, user role or payment result.
9. Use idempotency keys for booking/payment mutations.
10. Treat provider webhooks as untrusted, verify signatures, deduplicate events and make handlers idempotent.
11. Never mark a booking confirmed until provider confirmation is verified.
12. Never mark a payment successful based only on a client redirect.
13. Never invent live integrations. Use explicit `DEMO`, `SANDBOX`, `DEEPLINK`, `LIVE_PARTNER` states.
14. Do not scrape, automate or reverse engineer private apps/APIs. Respect provider terms, licences and branding rules.
15. No secrets in code, client bundles, logs, screenshots or test fixtures.
16. Add tests for success, failure, timeout, duplicate request, partial failure and refund paths.
17. Add accessible labels, keyboard navigation on web, reduced-motion support and sensible touch targets.
18. Every screen must have loading, empty, error, offline and success states as applicable.
19. Do not use placeholder buttons that do nothing. If a feature is not implemented, clearly disable it or show its actual status.
20. Keep documentation current.

## Required workflow
For each task:
- State objective and acceptance criteria.
- Inspect affected files.
- Propose a short implementation plan.
- Implement.
- Run formatting, lint, typecheck, unit tests and relevant integration/e2e tests.
- Fix failures; do not hide them.
- Summarise changed files, test results, limitations and next risks.

## Definition of done
A feature is not done because it renders. It is done when:
- UX works on supported screen sizes.
- API and database behaviour are implemented.
- Authorisation and validation are enforced server-side.
- Failure and retry behaviour is safe.
- Tests cover critical paths.
- Analytics and logs avoid personal/payment secrets.
- Documentation and API contracts are updated.
