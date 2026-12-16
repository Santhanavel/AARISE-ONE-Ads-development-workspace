# AARISE ONE Ads — Route & Page Inventory

## 1. Super Admin Portal (`/admin/*`)
- `/admin` — Super Admin KPIs & command centre
- `/admin/organizations` — Searchable directory (All, Advertisers, Publishers, First-Party, Third-Party, Pending, Verified, Suspended)
- `/admin/organizations/[orgId]` — Organization detail (members, campaigns, creatives, properties, ad units, finance, audit logs)
- `/admin/advertisements` — Campaign & creative management with independent approval/funding/activation/pause badges
- `/admin/publishers` — Unified first-party (`AARISE ONE First-Party Publisher`) & third-party publisher/property directory
- `/admin/activities` — Real-time delivery decisions & measurement events monitor
- `/admin/analytics` — Platform-wide delivery, engagement, and sandbox finance analytics
- `/admin/finance` — Advertiser wallets, ledger transactions, reconciliation runner
- `/admin/moderation` — Unified moderation queue for advertisers, publishers, properties, ad units, campaigns, creatives

## 2. Advertiser Portal (`/advertiser/*`)
- `/advertiser` — Overview, campaign list, sandbox wallet, and performance
- `/advertiser/campaigns/new` — Create CPC, CPM, or Fixed Placement campaign
- `/advertiser/creatives` — Upload image/video assets & submit creatives
- `/advertiser/wallet` — Dedicated sandbox wallet & transaction history
- `/advertiser/analytics` — Campaign & creative analytics
- `/advertiser/onboarding` — Advertiser business profile & verification

## 3. Common Publisher Portal (`/publisher/*`)
- `/publisher` — Overview, properties, analytics & engagement (shared by External Publishers & IWin)
- `/publisher/onboarding` — Publisher profile & verification
- `/publisher/properties` — Website & app registration, DNS/HTML/file/dev-localhost verification
- `/publisher/ad-units` — Banner, Video, Native, Text, Sponsored Listing ad units
- `/publisher/sdk-wizard` — Common 8-step SDK Integration Wizard with actionable empty states
- `/publisher/analytics` — Dedicated publisher analytics & earnings

## 4. Account & Dev Sandbox Routes
- `/login`, `/register`, `/organizations`, `/organizations/[orgId]/team`, `/settings/security`
- `/demo/advertisements`, `/demo/publisher`, `/demo/iwin`, `/demo/destination`
