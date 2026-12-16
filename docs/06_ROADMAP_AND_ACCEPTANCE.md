# 06 — AARISE ONE Ads: Roadmap and Acceptance

**Last Updated:** 2026-12-16  
**Overall Readiness:** **Accepted for Local Development & Sandbox Testing** (Not authorized for VPS deployment or live money)

---

## 1. Completed Development Phases

- **Phase 0:** Repository audit & baseline architecture decisions.
- **Phase 1 — Core Foundation:** Monorepo, Drizzle `pg-core` + PGlite, auth, sessions, TOTP MFA, multi-tenant orgs, RBAC, audit logs, AppShell.
- **Phase 2 — Advertiser Platform:** Onboarding, CPC/CPM/Fixed campaigns, budgets, IANA timezone scheduling, image/video creative uploads & moderation.
- **Phase 3 — Publisher Platform:** Onboarding, website/app properties, DNS/HTML/file/dev-localhost verification, SSRF guard, ad units, category/advertiser blocking.
- **Phase 4 — Delivery Engine:** `POST /v1/delivery/requests`, 12-step eligibility pipeline, `RulesBasedAdSelector`, HMAC delivery tokens, atomic pacing/frequency caps, house-ad fallback.
- **Phase 5 — Publisher SDK & IWin Adapter:** `@aarise/sdk-web` (`aarise.js`), safe DOM rendering, `IntersectionObserver` impressions, click tracking, `@aarise/iwin-adapter`, prohibited zones & academic-data rejection.
- **Phase 6 — Measurement, Billing & Ledger:** `POST /v1/events/batch`, IVT detection, CPC/CPM/Fixed qualification, sandbox wallets, immutable double-entry ledger, effective-dated revenue share, reconciliation.
- **Phase 7 — Admin, Security & Analytics:** Super Admin overview, moderation console, fraud cases, finance console, support tickets, notifications, kill switches, analytics.
- **Phase 8 & Readiness Correction:** Concurrency stress tests, PGlite backup/restore test, CI workflow, staged Playwright & k6 scripts, dependency audit reconciliation.
- **Stage 6 — Click-Through Conversion Tracking:** Implemented `0008_conversion_tracking.sql` (prepared in `packages/database/drizzle/pending/`, **unapplied**), opaque 256-bit `click_references`, unified server-side consent & `consent_revocations` enforcement, Browser Pixel (`POST /api/v1/conversions/pixel` + `AariseConversionPixel`), Server CAPI (`POST /api/v1/conversions/capi` + `conversion_api_keys` rotation/revocation), race-safe `eventId` deduplication & Browser/CAPI reconciliation, and `/advertiser/conversions` + `/admin/conversions` portals (zero ledger impact; view-through deferred).

---

## 2. Implementation Status Matrix

| Status Category | Items |
|---|---|
| **1. Implemented & Verified (Local + Vitest + Build)** | Auth/MFA/RBAC, Multi-tenancy, Advertiser & Publisher onboarding, Video/Image creative upload & moderation, 12-step delivery & fair 10+ campaign rotation, `@aarise/sdk-web` (`v1.1.0` lifecycle, errors, batching, refresh), `@aarise/iwin-adapter`, draggable `FloatingAdWrapper`, Measurement & Double-Entry Ledger, Concurrency safety, Role-separated portals, `/publisher/advertisements` preview, `/demo/advertisements` |
| **2. Implemented, Not Independently Verified Locally** | Real PostgreSQL 16+ migration & `pg_dump`/`pg_restore` (tested via PGlite only); Playwright E2E suite (`e2e/critical-flows.spec.ts`); `k6` 100/1,000/10,000 VU load test (`scripts/load-test-k6.js`); Redis distributed rate limiting/pacing |
| **3. Partially Implemented (Sandbox Adapters)** | Malware scanning (`SandboxMalwareScanner` -> needs ClamAV); Object storage (`LocalPrivateStorageAdapter` -> needs S3/R2); Email notifications (adapter -> needs SMTP/SES); Payment/Payout gateways (sandbox-only); `logoAssetId` & `productMetadata` DB persistence on `creative_versions` (works in contracts/preview/SDK; column persistence awaits Migration `0007` approval) |
| **4. Not Implemented / 5. Deferred** | Third-party Publisher Portal & self-service publisher onboarding, Real-time bidding (RTB) exchange, live Razorpay/bank payouts, non-IN/INR markets, automated production deployment |

---

## 3. Senior Developer Handover & Production Gate Checklist

Before authorizing staging/production deployment or live IWin pilot traffic:
1. Run `0000`–`0006` migrations and `pg_dump`/`pg_restore` against managed PostgreSQL 16+.
2. Execute Playwright E2E (`e2e/critical-flows.spec.ts`) and staged `k6` load tests (`scripts/load-test-k6.js`) against PostgreSQL + Redis staging.
3. Evaluate major-version upgrades for `drizzle-orm`, `next`, `zod`, and `postcss`.
4. Wire production ClamAV, S3 private storage, SMTP/SES, and set `COOKIE_SECURE=true` with strong KMS-managed `SESSION_SECRET` / `MFA_ENCRYPTION_KEY`.
5. Obtain explicit owner sign-off before enabling live payments, payouts, or any market beyond `IN`/`INR`.
