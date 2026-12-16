# AARISE ONE Ads — Local Demo Setup

## 1. Environment Configuration (`.env`)

Copy `.env.example` to `.env` at the repository root:

```powershell
Copy-Item .env.example .env
```

Key variables in `.env.example`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_ENV` | `development` | Enables dev-only local PGlite persistence, `localhost` domain verification adapter, and `/api/v1/dev/local-seed`. |
| `NODE_ENV` | `development` | Standard Node runtime mode. |
| `DATABASE_URL` | *(empty)* | Leave empty for local PGlite at `.pglite/aarise_local`. Provide a PostgreSQL 16+ URI to test against PostgreSQL. |
| `SESSION_SECRET` | `dev-only-insecure-session-secret-change-me-32chars` | Session cookie HMAC secret (dev-only placeholder). |
| `MFA_ENCRYPTION_KEY` | `dev-only-insecure-mfa-key-32chars-min` | TOTP secret encryption key (dev-only placeholder). |
| `COOKIE_SECURE` | `false` | Required to be `false` for `http://localhost:3000`. Must be `true` in staging/production. |
| `SANDBOX_MODE` | `true` | Restricts platform to sandbox operations. |
| `LIVE_PAYMENTS_ENABLED` | `false` | Keeps live advertiser payment gateways disabled. |
| `LIVE_PAYOUTS_ENABLED` | `false` | Keeps live publisher payouts disabled. |
| `DEFAULT_MARKET` | `IN` | Enabled sandbox market. |
| `DEFAULT_CURRENCY` | `INR` | Enabled sandbox currency (`USD` disabled). |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | Base URL for SDK requests and local links. |

## 2. Database Initialization & Persistence

- When `DATABASE_URL` is empty and `APP_ENV=development`, `apps/web/src/lib/server.ts` resolves PGlite storage to `.pglite/aarise_local`.
- Migrations are applied idempotently on server startup.
- To reset the local database, stop the Next.js dev server and run:

```powershell
Remove-Item -Recurse -Force .pglite\aarise_local
```

## 3. Starting Local Services

Build the SDK bundle once (or whenever `packages/sdk-web` changes) and start the Next.js server:

```powershell
npm.cmd install
npm.cmd run build --workspace=@aarise/sdk-web
npm.cmd run dev
```

## 4. Seeding Local Accounts

1. Navigate to `http://localhost:3000/login`.
2. Click **"Initialize Local Dev Accounts (Dev Only)"**, or run:

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/v1/dev/local-seed"
```

This endpoint returns `404` if `APP_ENV !== "development"` or `SANDBOX_MODE !== true`.

## 5. Troubleshooting

- **PowerShell `npm.ps1` execution policy error:** Always use `npm.cmd` and `npx.cmd`.
- **SDK script 404 at `/sdk/v1/aarise.js`:** Run `npm.cmd run build --workspace=@aarise/sdk-web` to emit `apps/web/public/sdk/v1/aarise.js`.
- **Delivery returns `NO_FILL`:** Ensure the advertiser is `approved`, the campaign is `approved` + `active` + funded in Sandbox Wallet, the creative is `approved`, the publisher profile + property + ad unit are `approved`, and market is `IN`/`INR`.
- **Kill switch active:** Check `/admin/moderation` or `/admin/finance` if delivery or event ingestion was paused.
