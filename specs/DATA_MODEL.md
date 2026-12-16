# Data Model — Initial Logical Schema

Use UUID primary keys, UTC timestamps, soft deletion only where justified, and explicit currency/amount fields. Store money as integer minor units (paise) plus ISO currency code; never use floating point for money.

## Core tables
### users
`id`, `phone_e164`, `email`, `display_name`, `status`, `created_at`, `updated_at`.

### user_sessions
`id`, `user_id`, `refresh_token_hash`, `device_id`, `expires_at`, `revoked_at`.

### providers
`id`, `code`, `display_name`, `legal_entity`, `status`, `terms_url`, `created_at`.

### provider_integrations
`id`, `provider_id`, `mode` (`LIVE_PARTNER|SANDBOX|DEMO|DEEPLINK|UNAVAILABLE`), `capabilities_json`, `region_codes`, `credential_secret_ref`, `health_status`, `last_health_check_at`.

### service_categories
`id`, `code`, `name`, `parent_id`, `is_enabled`.

### search_sessions
`id`, `user_id`, `category_id`, `origin_json`, `destination_json`, `criteria_json`, `created_at`.

### quotes
`id`, `search_session_id`, `provider_id`, `provider_quote_ref`, `amount_minor`, `currency`, `fare_breakdown_json`, `availability_status`, `vehicle_or_product_class`, `quoted_at`, `expires_at`, `terms_snapshot_json`, `source_mode`.

### bookings
`id`, `user_id`, `provider_id`, `category_id`, `client_reference`, `provider_booking_ref`, `status`, `amount_minor`, `currency`, `quote_id`, `idempotency_key`, `booking_payload_encrypted`, `confirmed_at`, `created_at`, `updated_at`.

### booking_events
`id`, `booking_id`, `event_type`, `from_status`, `to_status`, `actor_type`, `actor_id`, `source`, `correlation_id`, `metadata_redacted_json`, `created_at`.

### payments
`id`, `booking_id`, `gateway`, `gateway_order_ref`, `gateway_payment_ref`, `amount_minor`, `currency`, `status`, `idempotency_key`, `verified_at`, `created_at`.

### refunds
`id`, `payment_id`, `provider_refund_ref`, `amount_minor`, `currency`, `status`, `reason_code`, `created_at`, `updated_at`.

### webhook_events
`id`, `provider_id`, `external_event_id`, `event_type`, `signature_verified`, `payload_hash`, `processing_status`, `received_at`, `processed_at`.

### support_cases
`id`, `user_id`, `booking_id`, `category`, `status`, `assigned_to`, `created_at`, `updated_at`.

### notifications
`id`, `user_id`, `channel`, `template_code`, `status`, `scheduled_at`, `sent_at`, `provider_message_ref`.

### audit_logs
`id`, `actor_id`, `action`, `resource_type`, `resource_id`, `ip_hash`, `metadata_redacted_json`, `created_at`.

## Constraints and indexes
- Unique `(user_id, idempotency_key)` for booking requests.
- Unique `(provider_id, external_event_id)` for webhook deduplication where event IDs exist.
- Index bookings by `(user_id, created_at desc)` and `(provider_id, provider_booking_ref)`.
- Index quotes by `(search_session_id, quoted_at desc)`.
- Index payment gateway references.
- Enforce valid state transitions in domain layer and, for critical invariants, database constraints.
- Never store raw card data, CVV, UPI PIN or provider credentials in these tables.
- Encrypt sensitive booking payloads and restrict access.
