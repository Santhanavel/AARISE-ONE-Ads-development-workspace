# AARISE ONE Ads — Local Integration Test Report

## 1. Environment & Scope

- **Environment:** Windows 11, Node.js `v24.19.0`, npm `11.17.0`, local PGlite (`.pglite/aarise_local` for dev server; disposable in-memory PGlite for automated Vitest suites).
- **Market & Sandbox Configuration:** `APP_ENV=development`, `SANDBOX_MODE=true`, `DEFAULT_MARKET=IN`, `DEFAULT_CURRENCY=INR`, `LIVE_PAYMENTS_ENABLED=false`, `LIVE_PAYOUTS_ENABLED=false`, 70% publisher / 30% platform sandbox-only split.

## 2. Automated Verification Results

All checks executed cleanly after the final code edit:

| Check | Command | Result | Details |
| --- | --- | --- | --- |
| **SDK Bundle Build** | `npm.cmd run build --workspace=@aarise/sdk-web` | **Passed** | Emitted `dist/aarise.js` (`6.5kb`) and `apps/web/public/sdk/v1/aarise.js` (`6.5kb`). |
| **Workspace TypeScript** | `npm.cmd run typecheck` | **Passed** | 0 errors across all 13 workspaces. |
| **Vitest Suite** | `npm.cmd test` (`vitest run`) | **Passed** | **15 test files passed (15)**, **38 tests passed (38)** in `22.45s`. |
| **Next.js Production Build** | `npm.cmd run build --workspace=@aarise/web` | **Passed** | Compiled in `8.2s`; `46/46` static pages generated; zero lint/type errors. |

## 3. 20-Step End-to-End Acceptance Test (`packages/finance/src/__tests__/e2e-lifecycle.test.ts`)

The 20-step acceptance test (`// @vitest-environment jsdom`) passed in `721ms` (total file runtime `2198ms`) and verified:

1. **Account A (Advertiser):** Registration, login, India/INR advertiser profile creation, submission.
2. **Account B (External Publisher):** Registration, login, publisher profile, `localhost` property registration & dev-only domain verification, banner ad unit creation.
3. **Account C (IWin First-Party Publisher):** Standard publisher org with separate `student_portal` and `institute_portal` properties and approved placements (`student_dashboard`, `student_resources`, `institute_dashboard`, `institute_resources`).
4. **Super Admin Approvals:** MFA-enforced Super Admin approves advertiser, external publisher, IWin properties, ad units, campaign, and creative.
5. **Campaign & Creative:** CPC campaign creation, integer minor-unit budget/schedule, creative upload & moderation approval.
6. **Sandbox Funding:** Sandbox wallet deposit and campaign budget reservation.
7. **External SDK (`@aarise/sdk-web`) & IWin Adapter (`@aarise/iwin-adapter`):** Delivery request (`POST /v1/delivery/requests`), safe DOM rendering in `jsdom`, visibility-based impression tracking, click tracking, and `testMode: true` badge.
8. **Event Ingestion & Deduplication:** `POST /api/v1/events/batch` ingests render/impression/click events and deduplicates repeated `eventId`s.
9. **Zero Financial Impact in Test Mode:** Confirmed `testMode: true` events produce zero advertiser charges and zero publisher earnings.
10. **Prohibited IWin Zones & Academic Data Rejection:** Confirmed `mock_test`, `omr_screen`, `ai_tutor_answer`, and `ai_tutor_explanation` are blocked, and academic fields (`marks`, `examAnswers`, etc.) are rejected at both client adapter and server delivery boundaries.
11. **Super Admin Overview & Financial Reconciliation:** Verified persisted metrics and `0` reconciliation findings.

## 4. Three-Review-Cycle Summary

- **Cycle 1 (Implementation Review):** Implemented persistent `.pglite/aarise_local` for local dev, dev-only `allowLocalDevDomain` verification, `POST /api/v1/dev/local-seed`, Sandbox Wallet UI in `/advertiser`, unified moderation queue in `/admin/moderation`, `/publisher/onboarding`, 8-step `/publisher/sdk-wizard`, `/demo/publisher`, `/demo/iwin`, and `e2e-lifecycle.test.ts`.
- **Cycle 2 (Testing & Security Review):** Executed `sdk-web` build, 13-workspace `typecheck`, 15-file / 38-test `vitest run`, and `next build` (`46/46` routes). Confirmed dev-only endpoints/adapters remain strictly gated behind `APP_ENV=development` + `SANDBOX_MODE=true`.
- **Cycle 3 (Final Acceptance Review):** Verified all required documentation files (`README.md`, `LOCAL_DEMO_SETUP.md`, `END_TO_END_INTEGRATION_GUIDE.md`, `SDK_DEVELOPER_GUIDE.md`, `SDK_INTEGRATION_WIZARD.md`, `LOCAL_TEST_ACCOUNTS.md`, `IWIN_INTEGRATION_GUIDE.md`, `LOCAL_INTEGRATION_TEST_REPORT.md`) match the verified codebase and exact test results.

## 5. Remaining Local Limitations

- Local host does not have Docker, PostgreSQL 16+, Redis, `k6`, or Playwright browser binaries installed; live browser-rendering E2E via Playwright and HTTP load testing were not executed on this machine (`jsdom` + Vitest verified SDK DOM rendering and lifecycle instead).
- Live payment gateways and live publisher payouts remain disabled (`SANDBOX_MODE=true`).
