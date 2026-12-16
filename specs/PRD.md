# Product Requirements Document

## 1. Product
A unified Indian service-booking platform. Customers discover providers, compare eligible options, complete supported bookings, and manage all booking records in one app.

## 2. Target users
- Consumers who use multiple apps for travel, local mobility, food and entertainment.
- Families and frequent travellers who need one itinerary and booking history.
- Users who value transparent price, ETA, availability and cancellation information.

## 3. Core value proposition
One interface to discover and manage multiple services. Where provider permissions permit, the customer can complete booking without leaving the platform. Where they do not, the app provides a clearly labelled handoff to the provider.

## 4. MVP user journeys
### A. Onboarding
- Browse as guest where possible.
- Sign up/sign in with verified phone or supported identity flow.
- Ask only for permissions at the moment they are needed.
- Location is optional until a location-dependent feature is used.

### B. Discovery
- Home screen with search, service categories, recent searches and relevant modules.
- Service cards show actual supported status.
- No fabricated “nearby” content when location is unavailable.

### C. Search and compare
- Search by category-specific inputs.
- Results show provider, price or price range, currency, quote timestamp, expiry if supplied, availability and booking mode.
- Comparisons only combine equivalent products/vehicle classes and only where provider terms allow it.
- Sort/filter options must reflect actual data.

### D. Booking
- Revalidate availability and price before payment.
- Create a pending booking with an idempotency key.
- Initiate payment through an approved gateway/flow.
- Confirm with provider.
- Handle pending, failed, expired, cancelled and refund-pending states.
- Never infer confirmation from payment alone.

### E. Booking wallet
- Unified list of bookings from supported integrations.
- Provider reference, booking status, itinerary/item details, ticket/confirmation retrieval where permitted.
- Cancellation and refund status with clear ownership and next action.

### F. Support
- Help centre and booking-specific support entry.
- Display whether the provider or platform owns fulfilment/refund decisions.
- Record support cases and status.

## 5. MVP categories
Priority order, subject to partner access:
1. Intercity bus / travel inventory.
2. Hotels.
3. Public transport through eligible network participants.
4. Ride discovery and comparison only with compliant provider data sources.
5. Movies/events after commercial agreements.
6. Food ordering only after approved integration or direct merchant onboarding.

## 6. Admin
- User lookup with least-privilege access.
- Booking search and status timeline.
- Provider/integration health dashboard.
- Refund and support case visibility.
- Feature flags and category availability.
- Audit log for privileged actions.
- Demo/sandbox/live environment indicator.

## 7. Product quality requirements
- Fast first meaningful render; use skeletons rather than layout jumps.
- Clear price breakdown and cancellation terms before confirmation.
- Localise INR, dates, time zones and Indian phone formats.
- Responsive web and native mobile UX.
- WCAG-informed accessibility and reduced motion.
- No dark patterns, hidden fees or false scarcity.

## 8. MVP success metrics
- Search-to-result success rate.
- Result-to-booking conversion.
- Booking confirmation rate.
- Payment-to-provider-confirmation mismatch rate.
- Cancellation/refund resolution time.
- Repeat booking rate.
- Support contacts per completed booking.
- Provider API uptime, latency and error rate.
- Customer acquisition cost and contribution margin by category.

## 9. Investor-review demo
The demo must show:
- Real app navigation and polished UI.
- At least one end-to-end sandbox or authorised live booking flow.
- Clearly labelled demo fixtures for categories without partner access.
- Provider failure and retry scenario.
- Booking wallet and status updates.
- Admin visibility and audit trail.
- Automated test report and architecture documentation.
