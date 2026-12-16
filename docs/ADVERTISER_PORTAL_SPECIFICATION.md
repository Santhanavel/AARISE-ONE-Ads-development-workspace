# AARISE ONE Ads — Advertiser Portal Specification

- **Base Route:** `/advertiser`
- **Portal Mode:** `portalMode="advertiser"` in `AppShell`.
- **Authorization:** Organization membership with `advertiser` capability and scoped `advertiser:*` RBAC permissions.
- **Pages:**
  - `/advertiser` — Overview, campaign list, sandbox deposit/reserve controls, campaign & creative analytics.
  - `/advertiser/campaigns/new` — Create CPC, CPM, or Fixed Placement campaigns with integer minor-unit budgets and IANA timezone schedules.
  - `/advertiser/creatives` — Upload validated PNG/JPEG/WEBP or MP4/WEBM assets and submit creatives for moderation.
  - `/advertiser/wallet` — Dedicated sandbox wallet balances (`availableMinor`, `reservedMinor`, `spentMinor`) and ledger transaction history.
  - `/advertiser/analytics` — Dedicated campaign and creative performance report.
  - `/advertiser/onboarding` — Business/individual profile and verification submission.
