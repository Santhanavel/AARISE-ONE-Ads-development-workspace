# AARISE ONE Ads — Traceability Matrix

Maps `Doc/02_FUNCTIONAL_REQUIREMENTS.md` (`FR-*`) and Master Prompt requirements to implementation phases, code modules, and test suites.

| Req ID | Requirement Summary | Target Phase | Implementation Ref | Test Ref | Status |
|---|---|---|---|---|---|
| `FR-IAM-001`..`006` | User registration, orgs, multi-org membership, RBAC, MFA, audit logs | Phase 1 | `packages/auth/src/*` | `auth-tenant.test.ts` | `tested` |
| `FR-ADV-001`..`005` | Advertiser profile, verification workflow, status, dashboard | Phase 2 | `packages/advertiser/src/profile.ts` | `advertiser.test.ts` | `tested` |
| `FR-CAM-001`..`011` | Campaign CRUD, CPC/CPM/fixed, budget, timezone schedule, independent states, duplicate | Phase 2 | `packages/advertiser/src/campaigns.ts` | `advertiser.test.ts` | `tested` |
| `FR-CRT-001`..`007` | Creative formats, magic-byte/dimension validation, versioning, SSRF check, moderation | Phase 2 | `packages/advertiser/src/creatives.ts`, `creative-security.ts` | `creative-security.test.ts`, `advertiser.test.ts` | `tested` |
| `FR-PUB-001`..`007` | Publisher profile, properties, DNS/HTML/file/app verification, review, dashboard, blocking | Phase 3 | `packages/publisher/src/*`, `domain-verification.ts` | `domain-verification.test.ts`, `publisher.test.ts` | `tested` |
| `FR-INV-001`..`005` | Inventory hierarchy, ad unit approval, format compatibility, restrictions, test mode | Phase 3 | `packages/publisher/src/ad-units.ts` | `publisher.test.ts` | `tested` |
| `FR-DEL-001`..`008` | Ad request validation, 12-step eligibility, rules-based selection, signed tokens, no-fill, house ads, pacing, freq caps | Phase 4 | `packages/delivery/src/*` | `delivery.test.ts` | `tested` |
| `SDK-001` & `IWIN-001` | JS Publisher SDK (`aarise.js`), safe DOM rendering, `IntersectionObserver` tracking, & IWin adapter + no-ad zones | Phase 5 | `packages/sdk-web/src/*`, `packages/iwin-adapter/src/*` | `sdk-web.test.ts`, `iwin-adapter.test.ts` | `tested` |
| `FR-EVT-001`..`007` | Durable event ingestion, deduplication, IVT detection, billing qualification | Phase 6 | `packages/finance/src/events-billing.ts`, `ivt.ts` | `finance.test.ts`, `concurrency.test.ts` | `tested` |
| `FR-FIN-001`..`011` | Wallet, sandbox funding, reservations, CPC/CPM/fixed billing, immutable ledger, pub earnings, refunds, reconciliation | Phase 6 | `packages/finance/src/*`, `packages/database/src/schema/finance.ts` | `money.test.ts`, `finance.test.ts`, `concurrency.test.ts` | `tested` |
| `FR-ADM-001`..`007` | Super Admin dashboard, moderation, fraud, finance console, analytics/CSV, support, notifications, kill switches | Phase 2/3/7 | `packages/admin/src/*`, `apps/web/src/app/admin/*` | `admin.test.ts` | `tested` |
| `QA-001`..`020` | Security headers, CI/CD, concurrency stress, backup/restore, readiness & pilot docs | Phase 8 | `apps/web/src/middleware.ts`, `.github/workflows/ci.yml`, `docs/*` | `concurrency.test.ts`, `backup-restore.test.ts` | `tested` |
