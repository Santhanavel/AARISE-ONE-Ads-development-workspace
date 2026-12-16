# AARISE ONE Ads — Independent Advertising Network

AARISE ONE Ads is an independent, multi-tenant advertising technology platform supporting first-party AARISE ONE properties (including **IWin**) and external third-party publishers.

> **Sandbox & Local Mode Notice:** This repository is configured for **local development and sandbox testing only** (`APP_ENV=development`, `SANDBOX_MODE=true`, `DEFAULT_MARKET=IN`, `DEFAULT_CURRENCY=INR`). Live payments, live payouts, and real-money billing are disabled.

---

## Prerequisites (Windows)

- **Node.js** `22+` (verified on `v24.19.0`)
- **npm** `10+` (verified on `11.17.0`)
- **PowerShell:** Use `npm.cmd` / `npx.cmd` in Windows PowerShell if execution policy blocks `.ps1` shims.

---

## Quick Start (Windows PowerShell)

```powershell
# 1. Install workspace dependencies
npm.cmd install

# 2. Copy environment template
Copy-Item .env.example .env

# 3. Build the browser SDK bundle (apps/web/public/sdk/v1/aarise.js)
npm.cmd run build --workspace=@aarise/sdk-web

# 4. Start the local Next.js server (uses persistent local PGlite at .pglite/aarise_local)
npm.cmd run dev
```

Once the server is running at `http://localhost:3000`:

1. Open [http://localhost:3000/login](http://localhost:3000/login).
2. Click **"Initialize Local Dev Accounts (Dev Only)"** (calls `POST /api/v1/dev/local-seed`) or send a `POST` request to `/api/v1/dev/local-seed`.
3. Sign in with any of the seeded accounts (see [docs/LOCAL_TEST_ACCOUNTS.md](docs/LOCAL_TEST_ACCOUNTS.md)).

---

## Verification Commands

```powershell
# Strict TypeScript check across all 13 workspaces
npm.cmd run typecheck

# Full Vitest suite (unit, integration, concurrency, SDK, IWin, 20-step E2E)
npm.cmd test

# Build @aarise/sdk-web
npm.cmd run build --workspace=@aarise/sdk-web

# Production Next.js build
npm.cmd run build --workspace=@aarise/web
```

---

## Local Database Reset

When `DATABASE_URL` is empty and `APP_ENV=development`, the application persists local PGlite data under `.pglite/aarise_local`.
To reset your local database cleanly (stop the dev server first):

```powershell
Remove-Item -Recurse -Force .pglite\aarise_local
```

Then restart `npm.cmd run dev` and re-run `POST /api/v1/dev/local-seed` (or click the seed button on `/login`).

---

## Key Local Routes

- **Login & Local Seed:** `http://localhost:3000/login`
- **Advertiser Dashboard:** `http://localhost:3000/advertiser`
- **Publisher Dashboard:** `http://localhost:3000/publisher`
- **Publisher Onboarding:** `http://localhost:3000/publisher/onboarding`
- **SDK Integration Wizard:** `http://localhost:3000/publisher/sdk-wizard`
- **External Publisher Demo:** `http://localhost:3000/demo/publisher`
- **IWin First-Party Demo:** `http://localhost:3000/demo/iwin`
- **Super Admin Moderation:** `http://localhost:3000/admin/moderation`
- **Super Admin Finance:** `http://localhost:3000/admin/finance`

---

## Documentation Index

- [docs/LOCAL_DEMO_SETUP.md](docs/LOCAL_DEMO_SETUP.md) — Local environment, PGlite persistence, and `.env` setup
- [docs/LOCAL_TEST_ACCOUNTS.md](docs/LOCAL_TEST_ACCOUNTS.md) — Seeded Super Admin, Advertiser, External Publisher, and IWin credentials
- [docs/END_TO_END_INTEGRATION_GUIDE.md](docs/END_TO_END_INTEGRATION_GUIDE.md) — Step-by-step walkthrough from account setup to financial reconciliation
- [docs/SDK_DEVELOPER_GUIDE.md](docs/SDK_DEVELOPER_GUIDE.md) — `@aarise/sdk-web` (`aarise.js`) API, safe DOM rendering, and test mode
- [docs/SDK_INTEGRATION_WIZARD.md](docs/SDK_INTEGRATION_WIZARD.md) — Using the 8-step SDK Integration Wizard
- [docs/IWIN_INTEGRATION_GUIDE.md](docs/IWIN_INTEGRATION_GUIDE.md) — `@aarise/iwin-adapter`, portal isolation, and prohibited zones
- [docs/LOCAL_INTEGRATION_TEST_REPORT.md](docs/LOCAL_INTEGRATION_TEST_REPORT.md) — Observed verification results for the local E2E lifecycle
