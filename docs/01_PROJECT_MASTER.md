# 01 — AARISE ONE Ads: Project Master

**Last Updated:** 2026-12-16  
**Environment Status:** Local Development & Sandbox Mode Only (`APP_ENV=development`, `SANDBOX_MODE=true`)

---

## 1. Product Overview & Objectives

**AARISE ONE Ads** is an independent advertising management and delivery platform owned by AARISE ONE. In the active development phase, **IWin** (AARISE ONE's competitive exam preparation platform for TNPSC, SSC, and UPSC) is the **sole active advertising destination**, operating as internal first-party inventory (`publisherOwnershipType = "first_party"`).

- **Active Business Flow:** `Advertiser → AARISE ONE Ads → Super Admin Approval → Ad Delivery Engine → IWin → Measurement → Advertiser Analytics`.
- **Third-Party Publisher Network (Deferred):** Self-service third-party publisher registration and the public Publisher Portal are deferred until advertiser demand and the IWin model are validated. Existing publisher schema tables remain preserved internally so future multi-publisher expansion stays clean without complicating the current product.
- **Core Architectural Principle:** IWin uses the common delivery engine, SDK (`@aarise/sdk-web`), and measurement pipeline, and never bypasses eligibility, moderation, event validation, or academic privacy rules.

---

## 2. Business Model, Markets & Commercial Models

### 2.1 Enabled Sandbox Market & Currency
- **Enabled Market:** India (`IN`)
- **Enabled Currency:** `INR` (all monetary calculations use integer minor units — paise)
- **Disabled Markets/Currencies:** `USD` and all other countries are disabled by default in `market_enablement` until explicit owner approval.
- **Live Money Gate:** `LIVE_PAYMENTS_ENABLED=false`, `LIVE_PAYOUTS_ENABLED=false`. Real-money deposits, card/UPI charges, and bank payouts are strictly disabled.

### 2.2 Sandbox Revenue Share
- **Configurable Effective-Dated Split (`revenue_share_agreements`):** `70%` Publisher (`7000` bps) / `30%` Platform (`3000` bps) for sandbox testing only. Percentages are never hardcoded in business logic.

### 2.3 Commercial Models
1. **CPC (Cost Per Click):** Advertiser is billed only when a click passes token verification, deduplication, and deterministic IVT checks.
2. **CPM (Cost Per Thousand Impressions):** Visibility-qualified impressions (`IntersectionObserver` 50% for 1,000 ms) accumulate with deterministic minor-unit remainder handling.
3. **Fixed Placement:** Reserved placement model (`fixedPlacementRef`) matching an explicit `adUnitId`.

---

## 3. Core Product Decisions & Conflict Resolutions

| ID | Decision / Resolution | Details |
|---|---|---|
| **DEC-001** | **npm Workspaces Monorepo** | 13 workspaces under `apps/*` and `packages/*` (Node `v24.19.0`, `npm 11.17.0`). |
| **DEC-002** | **Next.js App Router + Strict TypeScript** | Tailwind CSS + Radix UI + `lucide-react`; delivery & event hot paths isolated in `@aarise/delivery` and `@aarise/finance`. |
| **DEC-003** | **PostgreSQL (`drizzle-orm/pg-core`) + PGlite** | Standard PostgreSQL schema; `@electric-sql/pglite` provides disposable in-memory test DBs and persistent `.pglite/aarise_local` in local dev because Docker/`psql` are not installed locally. |
| **DEC-004** | **Integer Minor-Unit Accounting** | Zero floating-point arithmetic for money; immutable double-entry ledger. |
| **DEC-005** | **Single Identity, Multi-Tenant Memberships** | One user can belong to multiple advertiser and/or publisher organizations with org-scoped RBAC. |
| **DEC-006** | **IWin as First-Party Publisher** | `publisherOwnershipType = "first_party"`; uses identical public APIs and SDK; strict no-ad zones and zero academic data sharing. |
| **DEC-007** | **Provider-Agnostic Payment/Payout Adapters** | `PaymentProvider` / `PayoutProvider` interfaces wired to sandbox adapters only. |
| **CONF-001** | **Phase Numbering** | Original planning pack used 7 phases (0–6); latest master instructions use 9 phases (0–8) followed by Readiness Correction, Local E2E, Portal Redesign, and UI/UX Upgrade. |

---

## 4. Development Restrictions & Key Terminology

- **Restrictions:** Local development only; no VPS/public hosting; no production DB migrations; no live payments/payouts; no real-user ad traffic; no academic data sharing; no fabricated dashboard metrics; maximum 3 review cycles per phase.
- **Terminology:**
  - **Organization (`organizations`):** Tenant entity with `capabilities` (`["advertiser"]`, `["publisher"]`, or both) and `publisherOwnershipType` (`"first_party"` | `"third_party"`).
  - **Property (`publisher_properties`):** Registered website, Android app, or iOS app under a publisher organization.
  - **Ad Unit (`ad_units`):** Placement slot (`banner`, `video`, `native_card`, `text_block`, `sponsored_listing`) under an approved property.
  - **Test-Mode Event (`isTest: true`):** Non-billable event (`TEST_EVENT_NOT_BILLABLE`) recorded for diagnostics/previews with `INR 0.00` charge and `INR 0.00` payable earnings.
