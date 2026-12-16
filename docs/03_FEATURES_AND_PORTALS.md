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
- **Publisher Network (`/admin/publishers`):** Unified directory clearly distinguishing `AARISE ONE First-Party Publisher` (IWin) from `Third-Party Publisher`, with property verification/approval badges and ad-unit/delivery/click stats.
- **Operations (`/admin/activities`, `/admin/analytics`):** Real-time `ad_decisions` and `measurement_events` feed + platform-wide analytics.
- **Finance (`/admin/finance`):** Advertiser wallets, ledger transactions, refund/payout counts, and on-demand financial reconciliation (`POST /api/v1/admin/finance/reconcile`).
- **Moderation Center (`/admin/moderation`):** Unified approval/rejection queue for advertiser profiles, publisher profiles, properties, ad units, campaigns, and creatives (with mandatory rejection reasons and MFA).

### 1.2 Advertiser Portal (`/advertiser/*`) — Implemented
Scoped to advertiser organization memberships:
- **Overview & Campaigns (`/advertiser`):** Visual campaign cards with `CreativePreview` thumbnails, budget utilization bars, sandbox wallet deposit (`+ INR 1,000 Sandbox`) & campaign reservation (`Fund (Sandbox)`), campaign & creative performance analytics, and `PreviewModal`.
- **Create Campaign (`/advertiser/campaigns/new`):** CPC, CPM, and Fixed Placement creation with integer minor-unit budgets and IANA timezone schedules.
- **Creatives (`/advertiser/creatives`):** Upload validated `image/png`, `image/jpeg`, `image/webp` (`50..2400px`, ≤2 MB) or `video/mp4`, `video/webm` (≤10 MB) assets, preview, version, and submit for moderation.
- **Wallet (`/advertiser/wallet`) & Analytics (`/advertiser/analytics`):** Dedicated sandbox balance, ledger transaction history, and campaign/creative metrics.
- **Organization Profile (`/advertiser/onboarding`):** Business/individual onboarding and verification submission.

### 1.3 Common Publisher Portal (`/publisher/*`) — Implemented
Shared identically by external third-party publishers and first-party **IWin**:
- **Overview (`/publisher`):** Verification status, registered properties, ad units, and database-backed analytics (Banner vs Video performance, By Ad Unit, By Creative/Campaign, Test-Mode vs Billable badge, Payable INR).
- **Organization Profile (`/publisher/onboarding`):** Business/individual publisher onboarding.
- **Properties (`/publisher/properties`):** Website, Android, and iOS registration; DNS TXT, HTML meta tag, `.well-known` file, and gated dev-only `localhost` verification.
- **Ad Units (`/publisher/ad-units`):** Create, submit, duplicate, and archive `banner`, `video`, `native_card`, `text_block`, and `sponsored_listing` placements.
- **Published Advertisements Preview (`/publisher/advertisements`):** Server-evaluated (`GET /api/v1/organizations/[orgId]/eligible-advertisements`) gallery of approved creatives eligible for the publisher's inventory, with Desktop/Mobile `PreviewModal`, video playback, ineligibility reasons, and zero billable events.
- **SDK Integration Wizard (`/publisher/sdk-wizard`):** 8-step wizard generating real-ID code for Plain HTML/JS, React, Next.js, and Vue 3, with live delivery check and actionable empty-state links when properties or ad units are missing.
- **Analytics (`/publisher/analytics`):** Dedicated delivery, impression, click, and sandbox earnings view.

### 1.4 Public Homepage (`/`) — Implemented
- **Header (`HomepageHeader`):** Brand `AARISE ONE Ads`, navigation (`Platform`, `Advertisers`, `Publishers`, `Ad Formats`, `How It Works`), `Sign in` (`/login`), `Get Started` (`/register`), responsive mobile menu, and compact sandbox mode banner.
- **Hero & Marketing Sections:** `"One Advertising Network. More Ways to Grow."` hero with product workflow mockup, Advertiser & Publisher platform overview, interactive `HomepageFormatsSection` (`Image Banner`, `Responsive Banner`, `Video`, `Native`), 3-step How It Works flow, Trust & Capabilities grid, dual conversion CTAs, and footer.
- **Homepage Advertisement Showcase (`HomepageAdSlot`):** Three real `TEST MODE` placements (Top Leaderboard Banner, Native/In-Content Placement, and Video Showcase) mounted via `@aarise/sdk-web` (`AariseAdsClient`) and `/api/v1/dev/demo-ad-config`, with graceful empty states when no eligible sandbox creatives exist.

### 1.5 Advertising Demo Experience (`/demo/*`) — Dev / Testing Tools
- **`/demo/advertisements`:** Realistic publisher website (**TechBlog Daily**) rendering Top Leaderboard, In-Content, Sidebar, and Video placements via `@aarise/sdk-web` in `TEST MODE`, with Desktop/Mobile toggle, Refresh Ads, and collapsible Event Inspector.
- **`/demo/publisher` & `/demo/iwin`:** Dedicated external publisher SDK demo and IWin Student/Institute portal demo (including prohibited-zone and academic-data rejection testing).
- **`/demo/destination`:** Safe local CTA landing page.

---

## 2. Dashboard Data Sources & Integrity

All dashboard metrics query PostgreSQL/PGlite directly (`ad_decisions`, `measurement_events`, `billing_qualification_records`, `advertiser_wallets`, `publisher_earnings`, `ledger_transactions`). Test-mode events (`isTest = true`, `ivtScore = 0`) are counted in test-mode engagement metrics while `billableEvents`, `spendMinor`, and `totalEarningsMinor` remain strictly `0` for test traffic.
