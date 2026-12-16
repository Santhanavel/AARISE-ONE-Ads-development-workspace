# AARISE ONE Ads — Common Publisher Portal Specification

- **Base Route:** `/publisher`
- **Portal Mode:** `portalMode="publisher"` in `AppShell`.
- **Unified Design:** Serves both **third-party external publishers** (`publisherOwnershipType = "third_party"`) and **first-party AARISE ONE publishers** (`publisherOwnershipType = "first_party"`, including **IWin**) through the exact same UI components, API contracts, and moderation workflows.
- **Pages:**
  - `/publisher` — Overview, properties summary, and persisted analytics (Banner vs Video, By Ad Unit, By Creative, Test-Mode vs Billable).
  - `/publisher/onboarding` — Publisher business/individual profile and verification submission.
  - `/publisher/properties` — Register websites/Android/iOS apps and complete ownership verification (DNS TXT, HTML meta tag, well-known file, or gated dev-only `localhost`).
  - `/publisher/ad-units` — Create, submit, duplicate, and archive ad units (`banner`, `video`, `native_card`, `text_block`, `sponsored_listing`).
  - `/publisher/sdk-wizard` — 8-step SDK Integration Wizard with real organization IDs and actionable empty-state links when properties or ad units are missing.
  - `/publisher/analytics` — Dedicated analytics & sandbox earnings breakdown.
