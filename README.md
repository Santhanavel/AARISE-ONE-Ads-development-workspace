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
3. Sign in with any of the seeded accounts (see [docs/05_DEVELOPMENT_AND_TESTING.md](docs/05_DEVELOPMENT_AND_TESTING.md)).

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

- [docs/01_PROJECT_MASTER.md](docs/01_PROJECT_MASTER.md) — Product overview, business model, markets, commercial models, and core decisions
- [docs/02_SYSTEM_ARCHITECTURE.md](docs/02_SYSTEM_ARCHITECTURE.md) — Tech stack, monorepo, database migrations, 12-step delivery, SDK, and IWin architecture
- [docs/03_FEATURES_AND_PORTALS.md](docs/03_FEATURES_AND_PORTALS.md) — Super Admin, Advertiser, Common Publisher, Published Ads Preview, and Demo portals
- [docs/04_SECURITY_AND_GOVERNANCE.md](docs/04_SECURITY_AND_GOVERNANCE.md) — Auth, MFA, RBAC, tenant isolation, IWin privacy rules, and double-entry ledger invariants
- [docs/05_DEVELOPMENT_AND_TESTING.md](docs/05_DEVELOPMENT_AND_TESTING.md) — Windows local setup, `.env`, seeded accounts, test results, and local limitations
- [docs/06_ROADMAP_AND_ACCEPTANCE.md](docs/06_ROADMAP_AND_ACCEPTANCE.md) — Completed phases, implementation status matrix, and handover checklist
