# AARISE ONE Ads — First-Party Publisher Architecture

## 1. Core Decision

First-party products owned by AARISE ONE (starting with **IWin**) operate as standard publisher organizations within the **Common Publisher Platform** rather than separate advertising systems.

## 2. Classification & Governance

- **Schema Field:** `organizations.publisher_ownership_type` (`"first_party"` | `"third_party"`, migration `0006_publisher_ownership.sql`).
- **Admin Visibility:** Super Admin `/admin/organizations` and `/admin/publishers` clearly label `first_party` publishers as **`AARISE ONE First-Party Publisher`** and external publishers as **`Third-Party Publisher`**.
- **Shared Infrastructure:** First-party publishers use the identical:
  - `publisher_profiles`, `publisher_properties`, `ad_units` tables
  - Moderation & approval workflows (`/api/v1/admin/moderation/publishers/*`)
  - Delivery engine (`POST /v1/delivery/requests`) & 12-step eligibility pipeline
  - Event ingestion (`POST /v1/events/batch`) & double-entry ledger
  - Common Publisher Portal (`/publisher/*`) & SDK Wizard (`/publisher/sdk-wizard`)
- **Zero Bypasses:** First-party ownership never bypasses property verification, ad-unit approval, campaign eligibility, or academic privacy rules.
