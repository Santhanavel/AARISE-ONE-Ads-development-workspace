# AARISE ONE Ads — Publisher Advertisement Preview Specification

- **Route:** `/publisher/advertisements`
- **API:** `GET /api/v1/organizations/[orgId]/eligible-advertisements`
- **Authorization:** Requires authenticated organization member with `publisher:reports:read` (`PERMISSIONS.PUBLISHER_REPORTS_READ`).
- **Server-Side Eligibility Evaluation:**
  Evaluates each creative against the publisher's verified, approved, active properties and approved, active ad units using the same rules as the delivery engine (publisher profile approval, property verification/approval, ad-unit format support, publisher restrictions, campaign approval/activation/funding/schedule, market/currency enablement, and advertiser verification).
- **Privacy & Financial Safety:**
  - Never exposes private advertiser financial balances or internal moderation notes.
  - Previewing creatives or toggling Desktop/Mobile in `PreviewModal` generates **zero** billable events.
