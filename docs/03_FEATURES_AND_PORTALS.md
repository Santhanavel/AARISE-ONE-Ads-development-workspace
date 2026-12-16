# 03 — AARISE ONE Ads: Features and Portals

**Last Updated:** 2026-12-16

---

## 1. Role-Separated Portal Architecture (`AppShell`)

`apps/web/src/components/app-shell.tsx` enforces distinct navigation per portal (`portalMode`: `"admin"` | `"advertiser"` | `"publisher"` | `"account"`):

### 1.1 Super Admin Portal (`/admin/*`) — Implemented
Requires staff role assignment (`staff_role_assignments`) + MFA-verified session:
- **Dashboard (`/admin`):** Live KPIs (`getSuperAdminOverview`) — advertisers, publishers, properties, ad units, valid impressions/clicks, reconciliation status, sandbox finance summary, enabled markets.
- **Organizations (`/admin/organizations`, `/admin/organizations/[orgId]`):** Searchable directory with filters (`All`, `Advertisers`, `Publishers`, `First-Party`, `Third-Party`, `Pending`, `Verified`, `Suspended`), suspend/reactivate controls, and full org detail (members, campaigns, creatives, properties, ad units, wallet, earnings, audit logs).
- **Advertisements (`/admin/advertisements`):** Visual campaign/creative cards with `CreativePreview` thumbnails, independent status badges (Campaign Approval, Creative Approval, Funding, Activation, Pause), pricing model filter, and `PreviewModal`.
- **IWin Inventory (`/admin/publishers`):** Internal Super Admin **IWin First-Party Inventory Management** console for IWin properties (`student_portal`, `institute_portal`), placements (`ad_units`), supported formats, allowed/prohibited contexts, and active/inactive toggles (`PATCH /api/v1/admin/inventory/ad-units/[adUnitId]`).
- **Operations (`/admin/activities`, `/admin/conversions`, `/admin/analytics`):** Real-time `ad_decisions` and `measurement_events` feed, click-through conversion/CAPI reconciliation monitor (`/admin/conversions`), and platform-wide analytics.
- **Finance (`/admin/finance`):** Advertiser wallets, ledger transactions, refund/payout counts, and on-demand financial reconciliation (`POST /api/v1/admin/finance/reconcile`).
- **Moderation Center (`/admin/moderation`):** Unified approval/rejection queue for advertiser profiles, publisher profiles, properties, ad units, campaigns, and creatives (with mandatory rejection reasons and MFA).

### 1.2 Advertiser Portal (`/advertiser/*`) — Implemented
Scoped to advertiser organization memberships:
- **Overview & Campaigns (`/advertiser`):** Visual campaign cards with `CreativePreview` thumbnails, budget utilization bars, sandbox wallet deposit (`+ INR 1,000 Sandbox`) & campaign reservation (`Fund (Sandbox)`), campaign & creative performance analytics, and `PreviewModal`.
- **Create Campaign (`/advertiser/campaigns/new`):** CPC, CPM, and Fixed Placement creation with integer minor-unit budgets and IANA timezone schedules.
- **Creatives (`/advertiser/creatives`):** Upload validated `image/png`, `image/jpeg`, `image/webp` (`50..2400px`, ≤2 MB) or `video/mp4`, `video/webm` (≤10 MB) assets, preview, version, and submit for moderation.
- **Wallet (`/advertiser/wallet`), Conversions (`/advertiser/conversions`) & Analytics (`/advertiser/analytics`):** Dedicated sandbox balance, ledger transaction history, Pixel/CAPI click-through conversion management (`TEST MODE`), and campaign/creative metrics.
- **Organization Profile (`/advertiser/onboarding`):** Business/individual onboarding and verification submission.

### 1.3 Third-Party Publisher Portal (`/publisher/*`) — Deferred (Internal Staff Only)
Self-service third-party publisher registration and the public Publisher Portal are **deferred** in the active IWin-only phase:
- `AppShell` navigation and `/organizations` org-creation no longer expose third-party publisher links or self-service `"publisher"` capability selection (`POST /api/v1/organizations` rejects non-staff `"publisher"` creation with `403`).
- Visiting `/publisher/*` as a non-staff user displays a **Third-Party Publisher Portal Is Deferred** notice; authorized Super Admin staff retain internal diagnostic access, and existing IWin first-party inventory records remain preserved.

### 1.4 Public Homepage (`/`) — Implemented
- **Header (`HomepageHeader`):** Brand `AARISE ONE Ads`, navigation (`How it works`, `Advertisers`, `IWin Inventory`, `Ad formats`), `Sign in` (`/login`), `Get started` (`/register`), responsive mobile menu, and compact sandbox mode banner.
- **Hero & Marketing Sections:** `"Your advertising network. One clear platform."` hero with dashboard preview, Advertiser & IWin First-Party Inventory overview, interactive `HomepageFormatsSection`, 3-step How It Works flow, Trust & Capabilities grid, CTAs, and footer.
- **Homepage Advertisement Showcase (`HomepageAdSlot` & `HomepageFloatingAd`):** Real `TEST MODE` placements mounted via `@aarise/sdk-web` (`createAariseClient`) and optional draggable `FloatingAdWrapper`.

### 1.5 Advertising Demo Experience (`/demo/*`) — Dev / Testing Tools
- **`/demo/advertisements`:** Realistic publisher website (**TechBlog Daily**) rendering Top Leaderboard, In-Content, Sidebar, and Video placements via `@aarise/sdk-web` in `TEST MODE`, with Desktop/Mobile toggle, Refresh Ads, and collapsible Event Inspector.
- **`/demo/publisher` & `/demo/iwin`:** Dedicated external publisher SDK demo and IWin Student/Institute portal demo (including prohibited-zone and academic-data rejection testing).
- **`/demo/destination`:** Safe local CTA landing page.

---

## 2. Dashboard Data Sources & Integrity

All dashboard metrics query PostgreSQL/PGlite directly (`ad_decisions`, `measurement_events`, `billing_qualification_records`, `advertiser_wallets`, `publisher_earnings`, `ledger_transactions`). Test-mode events (`isTest = true`, `ivtScore = 0`) are counted in test-mode engagement metrics while `billableEvents`, `spendMinor`, and `totalEarningsMinor` remain strictly `0` for test traffic.
