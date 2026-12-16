# API Contract Outline

Base path: `/v1`. JSON responses. OpenAPI is the source of truth. All mutations accept an `Idempotency-Key` where appropriate and return a request/correlation ID.

## Authentication
- `POST /auth/otp/request`
- `POST /auth/otp/verify`
- `POST /auth/logout`
- `GET /me`
- `PATCH /me`

Apply rate limits, abuse detection and OTP expiry. Consider a managed identity provider rather than building password security from scratch.

## Discovery
- `GET /categories`
- `GET /providers`
- `GET /home`
- `POST /searches`
- `GET /searches/{searchId}/results`
- `GET /quotes/{quoteId}`
- `POST /quotes/{quoteId}/revalidate`

Search request fields depend on category and must be schema-validated. Results include provider mode, quote timestamp, expiry, currency and terms metadata.

## Booking
- `POST /bookings`
- `GET /bookings`
- `GET /bookings/{bookingId}`
- `POST /bookings/{bookingId}/cancel`
- `GET /bookings/{bookingId}/events`

Booking creation must revalidate quote and provider availability. Server computes payable amount. Client cannot set final price or provider reference.

## Payments
- `POST /bookings/{bookingId}/payment-intent`
- `GET /payments/{paymentId}`
- `POST /webhooks/payments/{gateway}`

Verify gateway signatures and reconcile gateway status server-to-server.

## Provider webhooks
- `POST /webhooks/providers/{providerCode}`
- Verify signature/authentication, deduplicate, persist receipt before processing, acknowledge promptly and process asynchronously where appropriate.

## Admin
- `GET /admin/integrations`
- `GET /admin/bookings`
- `GET /admin/bookings/{bookingId}/timeline`
- `GET /admin/support-cases`
- `POST /admin/feature-flags`
- `GET /admin/audit-logs`

Admin endpoints require role-based access, step-up authentication for sensitive actions and immutable audit records.

## Standard error shape
`code`, `message`, `requestId`, `retryable`, `details` (safe and non-sensitive). Do not leak provider secrets or internal stack traces.
