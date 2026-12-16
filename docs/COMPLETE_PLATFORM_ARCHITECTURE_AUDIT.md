# AARISE ONE Ads — Complete Platform Architecture Audit

## 1. Executive Summary

AARISE ONE Ads has completed Phases 0–8 (13 monorepo workspaces, PostgreSQL/Drizzle schema, auth + TOTP MFA, multi-tenant RBAC, advertiser/publisher onboarding, moderation, 12-step delivery engine, `@aarise/sdk-web`, `@aarise/iwin-adapter`, double-entry ledger, and local E2E click tracking).

However, auditing the Next.js portal UX (`apps/web`) against the Master Platform Architecture reveals **four structural gaps**:
1. **Mixed Role Navigation (`AppShell`):** `apps/web/src/components/app-shell.tsx` currently renders Organizations, Advertiser Workspace, Publisher Workspace, SDK Wizard, Demo Pages, Security & MFA, and Admin links in a single flat sidebar. Super Admin is presented with publisher SDK and demo links, and role-specific portals lack dedicated navigation.
2. **Missing Super Admin Operational Sub-Pages:** Backend services exist in `@aarise/admin` and `/api/v1/admin/*`, but `/admin` only has `/admin` and `/admin/moderation`. Dedicated pages for `/admin/organizations`, `/admin/advertisements`, `/admin/publishers`, `/admin/activities`, `/admin/analytics`, and `/admin/finance` are missing.
3. **Missing Publisher Ownership Classification:** `organizations` does not yet explicitly classify publisher organizations as `first_party` (IWin) vs `third_party` (external publishers).
4. **SDK Wizard Empty-State UX:** `/publisher/sdk-wizard` needs explicit actionable empty states linking to `/publisher/properties` and `/publisher/ad-units` when no approved properties or ad units exist yet.

---

## 2. Existing Route Inventory & Required Corrections

| Route | Intended Role | Page Purpose | Data Source | Permissions | Status | Required Correction |
|---|---|---|---|---|---|---|
| `/` | Public | Platform landing & sign-in entry | Static + links | Public | Working | Keep clean entry + sandbox indicator |
| `/login` | Public | Email/password + TOTP MFA login & dev seed | `POST /api/v1/auth/login`, `/api/v1/dev/local-seed` | Public | Working | Preserve |
| `/register` | Public | New user registration | `POST /api/v1/auth/register` | Public | Working | Preserve |
| `/organizations` | Authenticated User | Org switcher & creation | `/api/v1/auth/me`, `/api/v1/organizations` | Authenticated | Working | Include `publisherOwnershipType` badge |
| `/organizations/[orgId]/team` | Org Owner / Admin | Member & invitation management | `/api/v1/organizations/[orgId]/members` | `org:members:manage` | Working | Preserve |
| `/settings/security` | Authenticated User | TOTP MFA setup & verification | `/api/v1/auth/mfa/*` | Authenticated | Working | Preserve |
| `/admin` | Super Admin / Staff | Super Admin KPIs & command centre | `getSuperAdminOverview` | Staff role + MFA | Partial | Add dedicated Admin Portal sidebar & all KPI cards |
| `/admin/moderation` | Super Admin / Moderator | Unified moderation queue | `/api/v1/admin/moderation/*` | Staff moderator + MFA | Working | Integrate into Admin Portal nav |
| `/admin/organizations` | Super Admin / Staff | Searchable org directory + detail page | `/api/v1/admin/organizations` | Staff + MFA | Missing | Build `/admin/organizations` and `/admin/organizations/[orgId]` |
| `/admin/advertisements` | Super Admin / Staff | All/Live/Pending/Rejected/Paused/Archived ads | `/api/v1/admin/advertisements` | Staff + MFA | Missing | Build `/admin/advertisements` |
| `/admin/publishers` | Super Admin / Staff | First-party & third-party publisher & property view | `/api/v1/admin/publishers` | Staff + MFA | Missing | Build `/admin/publishers` |
| `/admin/activities` | Super Admin / Staff | Real delivery, impression, click & IVT monitor | `/api/v1/admin/activities` | Staff + MFA | Missing | Build `/admin/activities` |
| `/admin/analytics` | Super Admin / Staff | Platform growth, format & market analytics | `/api/v1/admin/analytics` | Staff + MFA | Missing | Build `/admin/analytics` |
| `/admin/finance` | Super Admin / Finance | Wallets, earnings, ledger, reconciliation, kill switches | `/api/v1/admin/finance/*` | Finance / Super Admin + MFA | Missing | Build `/admin/finance` |
| `/advertiser` | Advertiser Org Member | Advertiser overview, campaigns, analytics | `/api/v1/organizations/[orgId]/*` | `advertiser:*` | Working | Use dedicated Advertiser Portal nav |
| `/advertiser/campaigns/new` | Advertiser Org Member | Create CPC/CPM/Fixed campaign | `POST .../campaigns` | `advertiser:campaign:manage` | Working | Preserve |
| `/advertiser/creatives` | Advertiser Org Member | Upload & submit image/video creatives | `POST .../assets`, `.../creatives` | `advertiser:creative:manage` | Working | Preserve |
| `/advertiser/onboarding` | Advertiser Org Member | Advertiser business profile & verification | `.../advertiser-profile` | `advertiser:profile:manage` | Working | Preserve |
| `/advertiser/wallet` | Advertiser Org Member | Dedicated sandbox wallet & transaction history | `.../finance/wallet`, `.../transactions` | `advertiser:billing:read` | Missing | Build `/advertiser/wallet` |
| `/advertiser/analytics` | Advertiser Org Member | Dedicated campaign & creative analytics | `.../analytics?scope=advertiser` | `advertiser:reports:read` | Missing | Build `/advertiser/analytics` |
| `/publisher` | Publisher Org Member | Common Publisher overview (External + IWin) | `.../publisher-profile`, `.../properties`, `.../analytics` | `publisher:*` | Working | Use dedicated Publisher Portal nav + ownership badge |
| `/publisher/onboarding` | Publisher Org Member | Publisher profile & verification | `.../publisher-profile` | `publisher:profile:manage` | Working | Preserve |
| `/publisher/properties` | Publisher Org Member | Website & app registration + verification | `.../properties` | `publisher:property:manage` | Working | Preserve |
| `/publisher/ad-units` | Publisher Org Member | Ad unit & placement management | `.../ad-units` | `publisher:ad_unit:manage` | Working | Preserve |
| `/publisher/sdk-wizard` | Publisher Org Member | Common 8-step SDK Integration Wizard | `.../properties`, `.../ad-units`, `/v1/delivery/requests` | `publisher:property:read` | Partial | Add actionable empty states & ownership badge |
| `/publisher/analytics` | Publisher Org Member | Dedicated publisher analytics & earnings | `.../analytics?scope=publisher`, `.../earnings` | `publisher:reports:read` | Missing | Build `/publisher/analytics` |
| `/demo/advertisements` | Dev / Testing Tool | Banner & Video live SDK demo | `/api/v1/delivery/requests`, `/api/v1/events/batch` | Dev/Sandbox | Working | Keep clearly marked as Dev Sandbox Demo |
| `/demo/publisher` | Dev / Testing Tool | External Publisher SDK demo | `/api/v1/delivery/requests` | Dev/Sandbox | Working | Keep clearly marked as Dev Sandbox Demo |
| `/demo/iwin` | Dev / Testing Tool | IWin Student/Institute & no-ad zone demo | `@aarise/iwin-adapter`, `/api/v1/delivery/requests` | Dev/Sandbox | Working | Keep clearly marked as Dev Sandbox Demo |
| `/demo/destination` | Dev / Testing Tool | Safe local CTA destination | Static | Public | Working | Preserve |

---

## 3. Existing Database, Roles, SDK & IWin Findings

- **Database:** 6 SQL migrations (`0000`–`0005`) across core, advertiser, publisher, delivery, finance, and admin. Needs additive `0006_publisher_ownership.sql` adding `publisher_ownership_type` (`first_party` | `third_party`) to `organizations`.
- **IWin First-Party Publisher:** Already uses the standard `organizations`, `publisher_profiles`, `publisher_properties`, and `ad_units` tables and `@aarise/iwin-adapter` wraps `@aarise/sdk-web` without duplicating delivery or billing logic. Seeding needs to set `publisherOwnershipType = "first_party"` for IWin and pre-register its Student Portal & Institute Portal properties cleanly.
- **Data Integrity:** All analytics in `packages/admin/src/analytics.ts` and `packages/admin/src/dashboard.ts` query real PostgreSQL/PGlite tables (`ad_decisions`, `measurement_events`, `billing_qualification_records`, `advertiser_wallets`, `publisher_earnings`, `ledger_transactions`). No fabricated dashboard numbers remain.
