# Provider Integration Register — Sutra Super App

> **Compliance Rule:** Technical feasibility is never permission. No provider may be labelled `LIVE_PARTNER` until executed commercial agreements, production credentials, certification tests, and live monitoring are complete.

## Integration Summary Matrix

| Provider Code | Display Name | Category | Current Mode | Comparison Permitted | Hosted Checkout | Fulfilment Owner | Blocker for `LIVE_PARTNER` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `bus_distributor_sbx` | Intercity Bus Network (GDS Sandbox) | Travel (Bus) | `SANDBOX` | Yes (within B2B GDS) | Yes | Bus Operator / Distributor | B2B distributor agreement (e.g. Bitla / Mantis / RedBus B2B) & prod API key |
| `hotel_distributor_sbx` | BharatStays B2B (Hotel Sandbox) | Travel (Hotels) | `SANDBOX` | Yes (within B2B GDS) | Yes | Hotel Property / Distributor | B2B hotel aggregator contract (e.g. TBO / Hotelbeds / Amadeus) & prod credentials |
| `ondc_mobility_sbx` | ONDC Mobility Network (Beckn Sandbox) | Mobility / Auto / Cab | `SANDBOX` | Yes (ONDC open protocol) | Yes (Beckn flow) | ONDC Seller NP / Driver | ONDC Buyer NP registration, staging/pre-prod sign-off, digital signing keys |
| `sutra_fleet_demo` | Local Partner Cabs (Demo Simulator) | Mobility | `DEMO` | Yes (deterministic fixture) | Yes (demo only) | Simulated Fleet Partner | Direct licensed fleet aggregator contracts per state |
| `uber_india` | Uber India | Mobility | `DEEPLINK` | **No** (prohibited by API terms without written consent) | No (external handoff) | Uber | Written commercial partnership & API approval |
| `ola_cabs` | Ola Cabs | Mobility | `DEEPLINK` | **No** (no open public comparison API) | No (external handoff) | Ola | Written commercial partnership & API approval |
| `rapido_india` | Rapido Bike & Auto | Mobility | `UNAVAILABLE` | **No** | No | Rapido | No public developer API; commercial outreach required |
| `kochi_metro_ondc` | Metro & City Transit (ONDC Transit Demo) | Public Transit | `DEMO` | N/A (single transit operator) | Yes (demo QR pass) | Transit Authority / Seller NP | ONDC Transit Buyer NP certification (KMRL / BMRCL / DMRC) |
| `flight_gds_demo` | Domestic Air GDS (Demo Simulator) | Travel (Flights) | `DEMO` | Yes (GDS terms) | Yes (demo only) | Airline / IATA GDS | IATA/NDC/Amadeus/TBO commercial contract & deposit |
| `irctc_rail` | IRCTC Indian Railways | Travel (Trains) | `DEEPLINK` | No | No (authorised PSP only) | IRCTC / Indian Railways | Authorised IRCTC B2C Partner / Principal Service Provider (PSP) licence |
| `local_kitchens_demo` | ONDC Food & Local Kitchens (Demo) | Food & Groceries | `DEMO` | Yes (catalogue discovery) | Yes (demo only) | Restaurant / Seller NP | ONDC F&B Buyer NP onboarding or direct merchant contracts |
| `swiggy_food` | Swiggy | Food & Groceries | `DEEPLINK` | **No** | No (external handoff) | Swiggy | Written Swiggy commercial/developer partner agreement |
| `cine_events_demo` | Cinema & Live Events (Demo) | Entertainment | `DEMO` | No | Yes (demo e-ticket) | Cinema / Event Organiser | Commercial ticketing distribution contract (PVR INOX / District / insider) |
| `bookmyshow` | BookMyShow | Entertainment | `DEEPLINK` | **No** | No (external handoff) | BookMyShow | Commercial affiliate / distribution API agreement |
| `bharat_deals_demo` | Curated Shopping & Deals (Demo) | Shopping | `DEMO` | Yes (price/offer index) | No / Demo checkout | Merchant | Affiliate network agreements / ONDC Retail Buyer NP |
| `razorpay_pg` | Razorpay Payment Gateway | Payments | `SANDBOX` | N/A | Hosted / Checkout SDK | Razorpay (RBI PA) | Razorpay KYC, live merchant keys, webhook secret & RBI PA compliance review |

---

## Detailed Provider Research

### 1. ONDC (Open Network for Digital Commerce)
1. **Official API availability:** Open Beckn Protocol v1.2+ specifications (`search`, `on_search`, `select`, `on_select`, `init`, `on_init`, `confirm`, `on_confirm`, `status`, `cancel`, `update`).
2. **Production access requirements:** Register as a Buyer Network Participant (BNP), complete ONDC staging & pre-prod log verification, Ed25519 signing / X25519 encryption key registration in ONDC Registry.
3. **Commercial requirements:** Network policies, buyer finder fee transparency, IGM (Issue & Grievance Management) + RSP (Reconciliation & Settlement Protocol) compliance.
4. **Supported operations:** Full async search, quote, init, confirm, status, cancel, refund/IGM across Mobility (Namma Yatri, Yaary, Metro), F&B, Retail.
5. **Geographic coverage:** Rapidly expanding across Bengaluru, Kochi, Chennai, Hyderabad, Delhi NCR, Mumbai, Kolkata, Mysuru.
6. **Pricing & comparison permissions:** Explicitly designed for open multi-seller discovery and transparent comparison.
7. **Branding restrictions:** Must attribute Seller NP / merchant transparently per ONDC UX guidelines.
8. **Booking restrictions:** Asynchronous callback architecture; quotes expire quickly in mobility.
9. **Cancellation & refund handling:** Governed by seller-declared cancellation terms and ONDC RSP/IGM flows.

### 2. Uber India
1. **Official API availability:** Enterprise / partner APIs (Uber for Business, Uber Direct, Trip Experiences); public consumer ride-hailing booking API is restricted to approved partners.
2. **Production access requirements:** Written partnership agreement and OAuth client approval from Uber.
3. **Commercial requirements:** Revenue/commercial contract and strict developer terms.
4. **Supported operations (without contract):** Authorised deep-link handoff (`DEEPLINK`) only.
5. **Geographic coverage:** 125+ Indian cities.
6. **Pricing & comparison permissions:** Uber developer terms prohibit displaying Uber fare estimates in side-by-side competitive price comparisons without express written permission.
7. **Branding restrictions:** Strict Uber brand guidelines; no logo modification.
8. **Booking restrictions:** Hosted in-app booking requires partner scope approval.
9. **Cancellation & refund handling:** Handled directly by Uber when booked via deep link.

### 3. Ola Cabs & Rapido
1. **Official API availability:** No open self-serve consumer booking or fare-comparison APIs. Corporate/partner access is private and invitation-only.
2. **Production access requirements:** Executed B2B partner contract.
3. **Commercial requirements:** Custom enterprise terms.
4. **Supported operations:** `DEEPLINK` handoff for Ola where permitted; `UNAVAILABLE` for Rapido until partner agreement exists.
5. **Pricing & comparison permissions:** Scraping or unofficial mobile API reverse-engineering is strictly prohibited.
6. **Cancellation & refund handling:** Provider-owned.

### 4. Swiggy (Food & Instamart)
1. **Official API availability:** Closed consumer ordering APIs; merchant/partner integrations are governed by direct B2B agreements.
2. **Production access requirements:** Written partner approval and approved attribution/checkout model.
3. **Supported operations:** `DEEPLINK` handoff only until partner approval; in-app food ordering path targets ONDC F&B Seller NPs or direct merchant onboarding.
4. **Branding & comparison restrictions:** Do not scrape menus/prices or imply partnership without written consent.

### 5. Intercity Bus Inventory Distributors (e.g., Bitla Software, Mantis / Travelyaari, RedBus B2B)
1. **Official API availability:** Mature REST/JSON B2B GDS APIs for Indian intercity buses.
2. **Production access requirements:** Company incorporation (Pvt Ltd/LLP), GSTIN, PAN, commercial agreement, prepaid wallet/deposit or credit line, sandbox certification.
3. **Supported operations:** Route search, seat layout, boarding/dropping points, fare revalidation, block seat, confirm ticket, cancel ticket, refund computation.
4. **Geographic coverage:** Pan-India (including Kerala corridors such as Kozhikode–Kochi, Bengaluru–Kochi, Mumbai–Pune).
5. **Recommended MVP Primary Slice:** Highest feasibility for an investor-reviewable real sandbox/live booking integration alongside ONDC.

### 6. Hotel Inventory Distributors (e.g., TBO Holidays, Amadeus, Hotelbeds, RateHawk)
1. **Official API availability:** Standardised REST/JSON B2B distribution APIs with sandbox environments.
2. **Production access requirements:** B2B contract, KYC, sandbox certification tests (search -> prebook/recheck -> book -> cancel).
3. **Supported operations:** City/geo search, room/rate plans, mandatory pre-book price/availability revalidation, booking confirmation, cancellation policy enforcement.
4. **Geographic coverage:** Pan-India and international.

### 7. Flight Distributors (Amadeus Self-Service/Enterprise, TBO Air, Mystifly, Duffel)
1. **Official API availability:** Strong REST/JSON APIs (Amadeus/Duffel offer sandbox test environments; Indian LCC domestic inventory typically uses TBO/TripJack/Mystifly).
2. **Production access requirements:** IATA/non-IATA B2B agency onboarding, deposit/settlement setup, PCI/ticketing compliance.
3. **Supported operations:** Offer search, fare rules, mandatory price confirm, PNR creation, ticketing, void/cancel/refund.

### 8. IRCTC (Indian Railways)
1. **Official API availability:** Strictly regulated; only authorised IRCTC Principal Service Providers (PSPs) and approved B2C partners may issue rail tickets.
2. **Production access requirements:** Substantial security deposit, IRCTC PSP agreement, technical/security audit, strict branding/fee disclosures.
3. **Supported operations without PSP licence:** Transparent `DEEPLINK` / informational handoff only. Never scrape IRCTC or impersonate an authorised agent.

### 9. BookMyShow & Event Ticketing
1. **Official API availability:** Private commercial partner APIs only.
2. **Production access requirements:** Commercial distribution agreement and settlement terms.
3. **Supported operations without contract:** `DEEPLINK` handoff for BookMyShow; `DEMO` fixtures for cinema seat selection architecture showcase.

### 10. Payment Gateway & Maps/Notifications
- **Razorpay:** Official Indian RBI-authorised Payment Aggregator with Sandbox/Test Mode (`rzp_test_*`), Orders API, Checkout SDK, HMAC-SHA256 webhook verification, and Refunds API. Architecture uses Razorpay-compatible Orders + HMAC verification flow so switching from local sandbox simulator to live `rzp_test_*` / `rzp_live_*` keys requires only environment configuration.
- **Google Maps Platform:** Official Places/Routes/Maps APIs (subject to Maps billing & attribution terms; no caching prohibited Places fields).
- **Firebase Cloud Messaging (FCM):** Push notifications for mobile/web with provider-agnostic notification service abstraction.
