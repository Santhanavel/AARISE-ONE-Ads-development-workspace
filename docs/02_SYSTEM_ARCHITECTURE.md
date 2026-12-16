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
12. Publisher advertiser/category restrictions & deterministic `RulesBasedAdSelector` (with approved house-ad fallback or `no_fill`)

### 3.2 First-Party vs. Third-Party Publisher Architecture
- **Common Publisher Platform:** Both third-party publishers and **IWin** (`publisherOwnershipType = "first_party"`) use `organizations`, `publisher_profiles`, `publisher_properties`, `ad_units`, `/publisher/*`, `/publisher/sdk-wizard`, `POST /v1/delivery/requests`, and `POST /v1/events/batch`.
- **IWin Integration:** Uses two separate properties (`student_portal` with `student_dashboard`, `student_resources`; `institute_portal` with `institute_dashboard`, `institute_resources`) and wraps `@aarise/sdk-web` with `@aarise/iwin-adapter` solely for policy allowlists, prohibited-zone guards, academic-field rejection, and runtime `disabledAdUnitIds`.
