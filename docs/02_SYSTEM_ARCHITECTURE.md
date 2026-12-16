# 02 — AARISE ONE Ads: System Architecture

**Last Updated:** 2026-12-16

---

## 1. Technology Stack & Monorepo Structure

- **Runtime & Language:** Node.js `v24.19.0`, TypeScript strict mode (`tsc --noEmit`), npm workspaces (`13` packages).
- **Web & API:** Next.js `15.5.31` (App Router), React, Tailwind CSS, Radix UI, Lucide icons.
- **Database & ORM:** PostgreSQL schema via Drizzle ORM (`drizzle-orm/pg-core`); local dev/CI uses `@electric-sql/pglite` (`serverExternalPackages: ["@electric-sql/pglite"]` in `apps/web/next.config.ts`).
- **SDK Bundler:** `esbuild` producing `apps/web/public/sdk/v1/aarise.js` (`7.4kb` IIFE).

### Workspaces (`apps/*` & `packages/*`)
1. `apps/web` (`@aarise/web`) — Portals (`/admin`, `/advertiser`, `/publisher`, `/demo/*`) & REST API routes (`/api/v1/*`, `/v1/*`).
2. `packages/contracts` (`@aarise/contracts`) — Strict Zod request/response schemas & RBAC permission constants.
3. `packages/config` (`@aarise/config`) — Environment loader & sandbox safety flags.
4. `packages/database` (`@aarise/database`) — Drizzle `pg-core` schemas, SQL migrations (`0000`–`0006`), PGlite/PG client, baseline seed.
5. `packages/domain` (`@aarise/domain`) — Minor-unit money math, image/video creative security, SSRF-safe domain verification.
6. `packages/auth` (`@aarise/auth`) — Argon2/scrypt password hashing, sessions, TOTP MFA, multi-tenant orgs & RBAC.
7. `packages/advertiser` (`@aarise/advertiser`) — Profiles, CPC/CPM/Fixed campaigns, creative assets/versions, moderation.
8. `packages/publisher` (`@aarise/publisher`) — Profiles, properties, domain/app verification, ad units, blocking restrictions.
9. `packages/delivery` (`@aarise/delivery`) — 12-step eligibility pipeline, `RulesBasedAdSelector`, HMAC delivery tokens, atomic pacing/frequency caps, rate limiter.
10. `packages/sdk-web` (`@aarise/sdk-web`) — Browser SDK (`AariseAdsClient`, safe DOM renderer, `IntersectionObserver` impressions, click tracking).
11. `packages/iwin-adapter` (`@aarise/iwin-adapter`) — Thin policy wrapper over `@aarise/sdk-web` enforcing IWin portal contexts, no-ad zones, and academic data rejection.
12. `packages/finance` (`@aarise/finance`) — Event ingestion, IVT detection, CPC/CPM/Fixed billing qualification, sandbox wallets, immutable double-entry ledger, reconciliation.
13. `packages/admin` (`@aarise/admin`) — Super Admin KPIs, org/ad/publisher/activity queries, fraud cases, support tickets, notifications, kill switches, analytics.

---

## 2. Database Architecture & Migrations

All migrations reside in `packages/database/drizzle/` and are additive-only:
- `0000_phase1_foundation.sql` — `users`, `sessions`, `organizations`, `organization_memberships`, `organization_invitations`, `staff_role_assignments`, `audit_logs`, `market_enablement`, `revenue_share_agreements`.
- `0001_phase2_advertiser.sql` — `advertiser_profiles`, `campaigns`, `creative_assets`, `creatives`, `creative_versions`, `moderation_reviews`.
- `0002_phase3_publisher.sql` — `publisher_profiles`, `publisher_properties`, `property_verification_challenges`, `ad_units`, `property_restrictions`, `ad_unit_restrictions`.
- `0003_phase4_delivery.sql` — `ad_decisions`, `delivery_pacing_counters`, `frequency_cap_counters`, `house_ads`.
- `0004_phase6_finance.sql` — `measurement_events`, `invalid_traffic_cases`, `billing_qualification_records`, `advertiser_wallets`, `campaign_budget_reservations`, `ledger_transactions`, `ledger_entries`, `publisher_earnings`, `refund_records`, `payout_requests`.
- `0005_phase7_admin.sql` — `support_tickets`, `support_ticket_messages`, `notifications`, `platform_kill_switches`.
- `0006_publisher_ownership.sql` — Adds `publisher_ownership_type` (`first_party` | `third_party`) to `organizations`.

---

## 3. System Data Flow & Delivery Pipeline

```mermaid
flowchart LR
  Pub["Publisher Site / IWin (@aarise/sdk-web)"] -->|"POST /v1/delivery/requests"| Del["12-Step Delivery Engine (@aarise/delivery)"]
  Del -->|"Signed deliveryToken + approved assetUrl"| Pub
  Pub -->|"GET /api/v1/public/assets/[assetId]"| Assets["Approved-Only Asset Store"]
  Pub -->|"POST /v1/events/batch (render, impression, click)"| Fin["Measurement & IVT Pipeline (@aarise/finance)"]
  Fin -->|"isTest=false & clean"| Ledger["Double-Entry Ledger & Wallets"]
  Fin -->|"isTest=true"| TestLog["Persisted Non-Billable Event"]
```

### 3.1 Twelve-Step Eligibility Pipeline (`decideAd`)
1. Request & nonce deduplication (`ad_decisions_unit_nonce_uq`) + timestamp skew check (±5 min)
2. Prohibited placement context guard (`mock_test`, `omr_screen`, `ai_tutor_answer`)
3. Publisher organization active & profile approved
4. Property ownership verified, approved, active
5. Ad unit approved & active
6. Market (`IN`) & currency (`INR`) enabled
7. Advertiser organization active & profile approved
8. Campaign approved, active, not emergency paused
9. Approved creative matching `allowedFormats` (`image_banner`, `video`, `native`, `text`, `sponsored_listing`)
10. Funding eligibility (`funded`, or `sandbox_funded` in `testMode`)
11. Schedule window (`startAt..endAt`), daily pacing counter, and HMAC-hashed `frequencyKey` cap
12. Publisher advertiser/category restrictions, `excludedTopics` override, & Stage B hybrid `RulesBasedAdSelector`:
    - **Cohorts:** `fixed_placement` (matching `adUnitId`) prioritized first; `cpc` and `cpm` kept in separate pricing cohorts ordered by persisted daily cohort delivery counts (`ad_decisions` UTC `bucketDate`) so incompatible raw bids are never compared.
    - **Hybrid Score (configurable, default `50%` contextual + `30%` min-max cohort bid + `20%` persisted fair rotation `1 / (1 + deliveriesToday)`):** Untargeted campaigns remain eligible as fallback (`0.25` baseline). Filled delivery decisions increment `delivery_pacing_counters` atomically inside `db.transaction`; financial billing remains strictly tied to qualified clicks/impressions.

### 3.2 First-Party vs. Third-Party Publisher Architecture
- **Common Publisher Platform:** Both third-party publishers and **IWin** (`publisherOwnershipType = "first_party"`) use `organizations`, `publisher_profiles`, `publisher_properties`, `ad_units`, `/publisher/*`, `/publisher/sdk-wizard`, `POST /v1/delivery/requests`, and `POST /v1/events/batch`.
- **IWin Integration:** Uses two separate properties (`student_portal` with `student_dashboard`, `student_resources`; `institute_portal` with `institute_dashboard`, `institute_resources`) and wraps `@aarise/sdk-web` with `@aarise/iwin-adapter` solely for policy allowlists, prohibited-zone guards, academic-field rejection, and runtime `disabledAdUnitIds`.

### 3.4 Stage 6 Click-Through Conversion Tracking Architecture
- **Click Reference (`click_references`):** Server-side 256-bit random opaque token (`ref_<base64url>`), SHA-256 hashed in DB (`ref_hash`), bound to `delivery_id`, `campaign_id`, `creative_id`, `ad_unit_id`, and `advertiser_org_id`, with configurable expiry (`1–30` days) and revocation. Zero internal IDs exposed.
- **Ingestion & Consent:** `POST /api/v1/conversions/pixel` (requires `consentState: "granted"` + verifiable HMAC `consentToken` + origin allowlist + rate limiting) and `POST /api/v1/conversions/capi` (Bearer SHA-256 `conversion_api_keys` + `X-Aarise-Timestamp` replay check + platform-reviewed `allowed_capi_bases` / `opt_in` token). Both enforce `consent_revocations` (`403 CONSENT_REQUIRED`) before persistence.
- **Deduplication & Reconciliation:** DB-enforced `UNIQUE (advertiser_org_id, pixel_id, event_id)` prevents double-counting; delayed CAPI events enrich earlier Pixel events (`verified_by_capi = true`) with immutable `conversion_reconciliation_logs`. Analytics only — zero financial ledger impact. View-through attribution is deferred.

### 3.3 `@aarise/sdk-web` Public API, Slot Lifecycle & Publisher Integration
- **Boundary of Responsibilities:**
  - **Publisher Website:** Controls container placement, width/height, inline/sticky/floating presentation (`FloatingAdWrapper` for optional dismissible/draggable floating ads), `adUnitId`, `supportedFormats`, and optional `videoAutoplay` (muted only) / `videoLoop` (off by default) / `refreshIntervalMs` (minimum `30,000 ms`).
  - **`@aarise/sdk-web` (`v1.1.0`):** Controls `createAariseClient(config)` validation, `ready()`, `getVersion()`, `getState()`, `destroy()`, delivery requests, safe DOM rendering (`renderAdSafely` — no `innerHTML`/`eval`), `IntersectionObserver` (`>= 50%` for `>= 1,000 ms`), click deduplication, microtask event batching (`flushEvents()`), and standardized `AariseSdkError` categories (`INITIALIZATION_ERROR`, `INVALID_CONFIGURATION`, `INVALID_AD_UNIT`, `UNAUTHORIZED_PUBLISHER`, `DELIVERY_UNAVAILABLE`, `NO_FILL`, `UNSUPPORTED_FORMAT`, `CREATIVE_RENDERING_FAILURE`, `ASSET_LOADING_FAILURE`, `TRACKING_FAILURE`, `DESTROYED_SLOT`).
  - **Backend (`@aarise/delivery`, `@aarise/finance`):** Authoritative for eligibility, campaign selection, signed `deliveryToken` issuance, IVT, billing qualification, and ledger postings.
- **10-Stage Slot Lifecycle:** `created` -> `validating` -> `requesting` -> `filled` / `no_fill` -> `rendering` -> `rendered` -> `observing` -> `impression_qualified` -> `clicked` -> `destroyed` (plus `error`). Destroyed slots abort in-flight fetches, pause/release `<video>` elements, disconnect observers/listeners, and never emit post-destroy tracking events.
- **Quick Integration (TypeScript / React / Plain JS):**
  ```ts
  import { createAariseClient } from "@aarise/sdk-web";

  const aarise = createAariseClient({
    apiBaseUrl: "https://ads.example.com",
    publisherId: "PUBLISHER_ORG_UUID",
    propertyId: "PROPERTY_UUID",
    environment: "sandbox", // "sandbox" | "production"
    testMode: true,
  });
  await aarise.ready();

  const destroySlot = aarise.mountSlot({
    adUnitId: "AD_UNIT_UUID",
    container: "#ad-slot",
    supportedFormats: ["image_banner", "video"],
    videoLoop: false,
    videoAutoplay: false,
    refreshIntervalMs: 30000,
    onStateChange: (state) => console.debug("Slot:", state),
    onError: (err) => console.warn(err.code, err.message),
  });
  ```
