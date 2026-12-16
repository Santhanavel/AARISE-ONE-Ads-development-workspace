# AARISE ONE Ads — Complete UI/UX Audit

## 1. Executive Findings

Following the portal separation work, all core backend routes and pages are functional, but the frontend user experience has several structural and visual gaps:
1. **Text-Heavy Lists Instead of Visual Cards:** Campaigns, organizations, properties, ad units, and advertisements are rendered as plain text rows without creative thumbnails, budget progress bars, or quick-preview modals.
2. **Missing Publisher Advertisement Preview (`/publisher/advertisements`):** Publishers cannot currently browse which approved advertisements are eligible for their properties/placements or preview banner dimensions and video playback.
3. **Internal-Form Look on `/demo/advertisements`:** The current demo page displays raw UUID input fields (`Publisher ID`, `Property ID`, etc.) instead of a realistic publisher website with header, article content, sidebar, footer, and desktop/mobile preview controls.
4. **Inconsistent Loading & Empty States:** Several pages show plain `"Loading..."` text instead of skeleton cards and icon-driven empty states with clear next actions.

## 2. Route-by-Route UI/UX Audit

| Route | Current Issues | Proposed Improvement |
|---|---|---|
| `/admin` | Plain KPI text cards without icons; limited visual hierarchy | Compact `KpiCard` grid with Lucide icons, clear Sandbox vs Live separation |
| `/admin/organizations` | Dense table only; no organization avatars or quick visual scanning | Visual organization cards + compact toggle, avatar initials, ownership & status badges |
| `/admin/advertisements` | Text-only campaign/creative rows; no creative thumbnails or preview | Visual ad cards with `CreativePreview` thumbnails, independent status pills, quick preview modal |
| `/admin/publishers` | Plain list of properties without visual summary cards | Publisher cards with ownership badges, property/ad-unit counts, verification & approval indicators |
| `/admin/activities` & `/admin/finance` | Raw tables without clear test vs billable visual separation | Compact KPI summary + clear Test (Non-Billable) vs Billable badges |
| `/advertiser` | Text-heavy campaign list; no creative thumbnail or budget progress bar | Visual campaign cards with creative preview, budget progress bar, CPC/CPM/Fixed badge, quick preview |
| `/advertiser/campaigns/new` | Single flat form without step guidance | 5-step progress indicator (`Details → Targeting → Creative → Budget → Review`) |
| `/publisher` | Plain property list; no dedicated ad-preview entry | Compact KPIs, visual property cards, direct link to Published Advertisements Preview |
| `/publisher/properties` | Form + plain property list | Visual property cards with type icons, verification/approval badges, ad-unit counts |
| `/publisher/ad-units` | Plain rows without dimension/format badges or preview | Visual ad-unit cards with format, dimensions, status, and preview action |
| `/publisher/advertisements` | **Missing** | **New:** Server-evaluated eligible advertisements gallery with banner/video preview modal |
| `/demo/advertisements` | Looks like an internal test form with UUID inputs | **Redesign:** Realistic publisher website ("TechBlog Daily") with leaderboard, in-content, sidebar & video placements, desktop/mobile switch, and collapsible test-event inspector |
