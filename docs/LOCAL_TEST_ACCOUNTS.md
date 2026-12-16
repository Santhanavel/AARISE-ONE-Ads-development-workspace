# AARISE ONE Ads — Local Test Accounts

All accounts below are seeded **exclusively** in local development mode (`APP_ENV=development` and `SANDBOX_MODE=true`) via `POST /api/v1/dev/local-seed` (or the button on `/login`).

> **Security Warning:** Never use these credentials in staging or production. `/api/v1/dev/local-seed` returns `404` outside `development` + `SANDBOX_MODE`.

## Seeded Accounts

| Role / Account | Email | Password | MFA (TOTP) | Purpose |
| --- | --- | --- | --- | --- |
| **Super Admin** | `admin@aarise.local` | `AdminPass123!` | Enabled (`JBSWY3DPEHPK3PXP`) | Approves advertisers, publishers, properties, ad units, campaigns, creatives; inspects finance & kill switches. |
| **Account A — Advertiser** | `advertiser@aarise.local` | `AdvPass123!` | Disabled | Manages advertiser profile, CPC/CPM/Fixed campaigns, creatives, sandbox wallet deposits, and campaign funding. |
| **Account B — External Publisher** | `publisher@aarise.local` | `PubPass123!` | Disabled | Manages external website property (`localhost`), ad units, SDK Integration Wizard, and test-mode diagnostics. |
| **Account C — IWin First-Party Publisher** | `iwin@aarise.local` | `IwinPass123!` | Disabled | Standard publisher org with separate `student_portal` and `institute_portal` properties and approved placements. |

## Generating TOTP Codes for Super Admin

When signing in as `admin@aarise.local`, MFA is required. Add the base32 secret `JBSWY3DPEHPK3PXP` to any authenticator app, or compute the current 6-digit TOTP locally during testing.
