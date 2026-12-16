# Security, Privacy and Compliance Baseline

This is an engineering checklist, not legal advice. Obtain Indian legal, tax, payments and sector-specific advice before production.

## Security
- Threat model authentication, booking, payment, webhooks, admin and provider credentials.
- OWASP ASVS-informed web controls and OWASP MASVS-informed mobile controls.
- TLS everywhere; encryption at rest.
- Secret manager; rotate credentials; least privilege.
- MFA/step-up authentication for admin and sensitive actions.
- RBAC and object-level authorisation on every resource.
- Rate limits, bot/OTP abuse controls and account takeover monitoring.
- Input validation, output encoding, CSRF protections where applicable, secure headers.
- Dependency scanning, SAST, secret scanning and container scanning in CI.
- Signed webhook verification, replay protection and idempotent handlers.
- Redact personal data, tokens and payment references from logs.
- Security review and penetration test before public launch.

## Privacy
- Data inventory and purpose limitation.
- Clear privacy notice and consent where required.
- Collect location only when necessary and explain why.
- Retention schedule and deletion workflows, subject to legal retention duties.
- Access/export/correction/grievance processes as applicable.
- Vendor and processor agreements.
- Incident response and breach notification procedures aligned with applicable law.

## Payments
- Use an authorised payment provider and follow its approved integration.
- Do not store card numbers, CVV, UPI PIN or payment credentials.
- Verify payment server-to-server.
- Reconcile gateway, provider and internal booking states.
- Assess RBI payment aggregator rules if collecting, pooling or settling funds.
- Never describe an internal ledger as a wallet unless legal/payment permissions support it.

## Consumer protection
- Display provider identity and platform role.
- Disclose total price, fees, taxes, cancellation and refund terms before purchase.
- Do not show fake ratings, scarcity, discounts or availability.
- Explain which party fulfils the service and handles provider-side decisions.
- Provide accessible grievance and support channels.

## Release gates
No production booking launch until legal review, partner permission, security testing, incident runbook, backup restore test and payment reconciliation test are complete.
