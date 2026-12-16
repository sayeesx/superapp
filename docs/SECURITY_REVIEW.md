# Security, Privacy & Compliance Review — Sutra Super App

> **Disclaimer:** This document is an engineering security baseline and threat model, not legal advice. Engage qualified Indian legal, tax, RBI payments, and data-protection counsel before any production launch.

## 1. Threat Model & Enforced Controls

| Threat Domain | Risk | Control Implemented in MVP |
| --- | --- | --- |
| **Authentication & Session Hijacking** | OTP brute-force, stolen refresh tokens | 6-digit OTP stored as SHA-256 hash (`otp_challenges`) with 5-minute TTL, max 5 attempts, per-phone sliding-window rate limit. Refresh tokens rotated on every refresh and revocable in `user_sessions`. |
| **Client-Side Price / Status Tampering** | Client sends manipulated price or fake `CONFIRMED` status | Server strictly computes payable `amountMinor` (paise) from persisted `quotes` + live adapter revalidation. `BookingStatus` transitions enforced via `assertValidBookingTransition()`. `PAYMENT_PENDING -> CONFIRMED` is forbidden without `PROVIDER_PENDING` verification. |
| **Forged Payment Callbacks** | Client spoofs gateway redirect success | `POST /v1/payments/verify` verifies `HMAC-SHA256(orderRef|paymentRef, RAZORPAY_KEY_SECRET)` using `crypto.timingSafeEqual`. `RAZORPAY_KEY_SECRET` never leaves the API server. |
| **Duplicate Bookings / Double Charge** | Retries on flaky mobile networks | Mandatory `Idempotency-Key` header on `POST /v1/bookings` enforced by PostgreSQL unique constraint `(user_id, idempotency_key)` and unique `payments.idempotency_key`. |
| **Webhook Spoofing & Replay** | Unverified or duplicated provider/payment webhooks | HMAC signature verified before processing; deduplicated via PostgreSQL unique constraints `(gateway_code, external_event_id)` and `(provider_id, external_event_id)` in `webhook_events`. |
| **Broken Object-Level Authorization (BOLA)** | User B reads or cancels User A's booking | Every booking, payment, location, and support endpoint enforces `resource.userId === req.user.sub` (unless `ADMIN`/`SUPPORT`), verified by automated Supertest `403` integration tests. |
| **Privilege Escalation / Silent Admin Edits** | Customer hits `/v1/admin/*`; operator silently edits confirmed records | `RolesGuard` enforces `ADMIN`/`SUPPORT` on `/v1/admin/*`. Confirmed bookings are locked against mutation (`400 IMMUTABLE_BOOKING_RECORD`). Every privileged mutation writes an append-only row to `audit_logs` with hashed IP and redacted metadata. |
| **PII & Secret Exposure at Rest / In Logs** | Traveller PII leaked in DB dump or application logs | `booking_payload_encrypted` encrypted with AES-256-GCM + random 96-bit IV + auth tag. `redactSensitiveData()` strips phones, emails, tokens, OTPs, and signatures before writing event/audit metadata. Zero raw card/CVV/UPI PIN fields exist in schema. |
| **Competitive Comparison Terms Breach** | Scraping or prohibited Uber/Ola fare comparison | `ComparisonEngine` enforces `allowsCompetitiveComparison` server-side; Uber, Ola, Swiggy, IRCTC, and BookMyShow operate strictly as `DEEPLINK` or `UNAVAILABLE` handoffs. |

## 2. Indian Regulatory & Legal Flags for Pre-Production Counsel
1. **DPDP Act (Digital Personal Data Protection Act, 2023):** Finalise bilingual consent notices, Data Fiduciary obligations, retention schedules, erasure/correction workflows, and Grievance Officer details.
2. **RBI Payment Aggregator (PA) & PPI Guidelines:** Ensure funds settle directly via an RBI-authorised Payment Aggregator (e.g., Razorpay) and confirm Sutra never holds customer balances or markets the Booking Vault as a stored-value wallet.
3. **Consumer Protection (E-Commerce) Rules, 2020:** Display provider legal entity, total GST-inclusive price breakdown, cancellation/refund policy, and fulfilment ownership on every checkout screen (already structurally built into `FareBreakdownPanel` and `SupportCase`).
4. **Sector Licences:** IRCTC Principal Service Provider (PSP) licence for rail ticketing; ONDC Buyer NP certification for open mobility/F&B/transit; IATA/GDS contracts for air inventory.
