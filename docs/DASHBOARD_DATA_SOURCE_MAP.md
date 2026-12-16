# AARISE ONE Ads — Dashboard Data Source Map

Every metric displayed across Super Admin, Advertiser, and Publisher dashboards originates from PostgreSQL/PGlite tables queried server-side. No hardcoded or fabricated metrics are used.

| Dashboard / Widget | API Endpoint | Authoritative Service / Tables | Scope & Auth | Test-Mode & Dedupe Handling |
|---|---|---|---|---|
| **Super Admin Overview** | `GET /api/v1/admin/overview` | `getSuperAdminOverview` (`organizations`, `advertiser_profiles`, `publisher_profiles`, `publisher_properties`, `ad_units`, `campaigns`, `ad_decisions`, `measurement_events`, `advertiser_wallets`, `publisher_earnings`) | Staff role + MFA | Real persisted counts; reconciliation via `runFinancialReconciliation` |
| **Admin Organizations** | `GET /api/v1/admin/organizations`, `[orgId]` | `listAdminOrganizations`, `getAdminOrganizationDetail` | Staff + MFA | Includes `publisherOwnershipType` (`first_party` / `third_party`) |
| **Admin Advertisements** | `GET /api/v1/admin/advertisements` | `listAdminAdvertisements` (`campaigns`, `creatives`, `creative_versions`, `ad_decisions`, `measurement_events`) | Staff + MFA | Independent `approvalStatus`, `fundingStatus`, `activationStatus`, `emergencyPauseStatus` |
| **Admin Publishers** | `GET /api/v1/admin/publishers` | `listAdminPublishers` (`organizations`, `publisher_profiles`, `publisher_properties`, `ad_units`, `ad_decisions`, `measurement_events`) | Staff + MFA | Distinguishes `first_party` vs `third_party` |
| **Admin Activity Monitor** | `GET /api/v1/admin/activities` | `listAdminActivities` (`ad_decisions`, `measurement_events`) | Staff + MFA | Shows `isTest` (`Test (Non-Billable)` vs `Billable`) |
| **Advertiser Analytics** | `GET /api/v1/organizations/[orgId]/analytics?scope=advertiser` | `getAdvertiserAnalytics` (`campaigns`, `creatives`, `ad_decisions`, `measurement_events`, `billing_qualification_records`) | `advertiser:reports:read` | Counts clean + valid test-mode events separately from `billableEvents`; `spendMinor = 0` for test events |
| **Publisher Analytics** | `GET /api/v1/organizations/[orgId]/analytics?scope=publisher` | `getPublisherAnalytics` (`publisher_properties`, `ad_units`, `ad_decisions`, `measurement_events`, `publisher_earnings`) | `publisher:reports:read` | Deduplicated by `event_id` & `dedupe_key`; `totalEarningsMinor = 0` for test events |
| **Advertiser Wallet** | `GET /api/v1/organizations/[orgId]/finance/wallet` | `getAdvertiserWallet` (`advertiser_wallets`, `ledger_transactions`) | `advertiser:billing:read` | Sandbox-only INR balances |
