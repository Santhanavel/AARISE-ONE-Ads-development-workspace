# 05 — AARISE ONE Ads: Development and Testing

**Last Updated:** 2026-12-16

---

## 1. Local Environment Setup (Windows PowerShell)

- **Prerequisites:** Node.js `22+` (verified `v24.19.0`), npm `10+` (verified `11.17.0`). Use `npm.cmd` / `npx.cmd` in Windows PowerShell if execution policy blocks `.ps1` shims.
- **Environment File:** Copy `.env.example` to `.env`:
  - `APP_ENV=development`, `NODE_ENV=development`, `DATABASE_URL=` (empty uses `.pglite/aarise_local`), `COOKIE_SECURE=false`, `SANDBOX_MODE=true`, `LIVE_PAYMENTS_ENABLED=false`, `LIVE_PAYOUTS_ENABLED=false`, `DEFAULT_MARKET=IN`, `DEFAULT_CURRENCY=INR`, `NEXT_PUBLIC_APP_URL=http://localhost:3000`.

### Startup & Seed Commands
```powershell
npm.cmd install
npm.cmd run build --workspace=@aarise/sdk-web
npm.cmd run dev
```
1. Open `http://localhost:3000/login` and click **"Initialize Local Dev Accounts (Dev Only)"** (or `POST /api/v1/dev/local-seed`).
2. Seeded Local Accounts (dev-only):
   - **Super Admin:** `admin@aarise.local` / `AdminPass123!` (TOTP secret: `JBSWY3DPEHPK3PXP`)
   - **Advertiser:** `advertiser@aarise.local` / `AdvPass123!`
   - **External Publisher:** `publisher@aarise.local` / `PubPass123!` (`third_party`)
   - **IWin Publisher:** `iwin@aarise.local` / `IwinPass123!` (`first_party`)
3. Reset local DB (stop server first): `Remove-Item -Recurse -Force .pglite\aarise_local`.

---

## 2. Verification Commands & Latest Observed Results

| Check | Command | Latest Observed Result |
|---|---|---|
| **SDK Bundle Build** | `npm.cmd run build --workspace=@aarise/sdk-web` | **Passed** (`dist/aarise.js` & `apps/web/public/sdk/v1/aarise.js`, `15.1kb`) |
| **Workspace TypeScript** | `npm.cmd run typecheck` | **Passed** (`0` errors across all 13 workspaces) |
| **Vitest Suite** | `npm.cmd test -- --testTimeout=60000` | **Passed** (**17 test files passed, 45 tests passed** in `49.70s`) |
| **Next.js Production Build** | `npm.cmd run build --workspace=@aarise/web` | **Passed** (compiled in `9.1s`, `64/64` static pages generated) |

### Key Verified Test Suites
- **Financial Concurrency (`concurrency.test.ts`):** 10 concurrent reservations against 5,000 paise -> 2 succeeded; 20 concurrent CPC clicks (500 paise) against 5,000 paise -> 10 billed, 10 rejected (`0` overspend); 10 concurrent identical refunds -> 1 posted.
- **SDK Lifecycle & Fair Selection (`sdk-web.test.ts`, `fair-selection.test.ts`):** Verified `v1.1.0` initialization validation, `ready()`, 10-stage slot lifecycle, typed `AariseSdkError` categories, video `loop=false` default + optional muted autoplay/loop, `30,000 ms` refresh floor, event batching, and starvation-free rotation across 10 simultaneously eligible live campaigns in sequential & concurrent PGlite tests.
- **20-Step E2E Lifecycle (`e2e-lifecycle.test.ts`) & Video/Banner Click Tracking (`advertiser-publisher-click-tracking.test.ts`):** Verified Account A/B/C, Super Admin approvals, MP4 video & 728×90 PNG upload, SDK rendering in `jsdom`, click tracking, duplicate rejection, zero billing in `testMode`, IWin no-ad zones, and `0`-finding reconciliation.
- **Live Browser Verification (`http://localhost:3000`):** Verified `/login`, dev seed, `/demo/advertisements` delivery (`HTTP 200`) & click events (`HTTP 202`, `accepted: true`, `billable: false`), `/publisher`, and `/advertiser` persisted counts.

---

## 3. Unavailable Local Infrastructure & Known Limitations

- **PostgreSQL 16+ / Docker / `pg_dump`:** Not installed on this local Windows host; database tests ran on in-process PGlite (including PGlite dump/restore in `backup-restore.test.ts`). Real PostgreSQL 16+ CI verification is configured in `.github/workflows/ci.yml` and required before production.
- **Playwright CLI & `k6` + Redis:** Playwright browser binaries, `k6`, and Redis are not installed locally (`playwright.config.ts`, `e2e/critical-flows.spec.ts`, and `scripts/load-test-k6.js` are staged for Linux/CI).
- **Dependency Audit (`npm audit --omit=dev`):** 4 known major-version advisories (`drizzle-orm`, `postcss`, `next`, `zod` — 3 high, 1 moderate) tracked for scheduled major upgrades.
