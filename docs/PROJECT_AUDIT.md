# AARISE ONE Ads — Project Audit (Phase 0)

**Audit Date:** 2026-12-16  
**Auditor:** Principal Software Architect / Engineering Agent  
**Repository:** `d:\personal\AARISE-ONE-Ads-development-workspace`  
**Git Branch / Commit:** `main` @ `56596f9` ("Doc added")

---

## 1. Executive Summary

The repository is currently a **greenfield planning workspace**. It contains the complete AARISE ONE Ads planning pack (`Doc/`) and the Master Development Prompt (`AARISE_ONE_Ads_Master_Development_Prompt_v1.0.md`), but **no application source code, package manifests, database schemas, migrations, tests, or infrastructure configuration exist yet**.

All product, architectural, financial, security, and operational requirements must be built from scratch following the approved planning baseline.

---

## 2. Documentation Files Discovered and Read

All 13 Markdown files in the repository were discovered and read completely:

| File | Purpose | Status in Repo |
|---|---|---|
| `AARISE_ONE_Ads_Master_Development_Prompt_v1.0.md` | Master execution instructions, module scope, governance, and acceptance criteria | Present |
| `Doc/INDEX.md` | Reading order and index of the planning pack | Present |
| `Doc/00_README_AND_DECISIONS.md` | Product baseline, approved direction, scope principles, next steps | Present |
| `Doc/01_PRODUCT_REQUIREMENTS.md` | PRD: vision, user types, org model, commercial models, formats, targeting, KPIs | Present |
| `Doc/02_FUNCTIONAL_REQUIREMENTS.md` | FRD: 50+ numbered functional requirements (`FR-*`) and acceptance scenarios | Present |
| `Doc/03_SYSTEM_ARCHITECTURE.md` | Logical architecture, modular monorepo structure, proposed tech stack, ADRs | Present |
| `Doc/04_DATA_MODEL_AND_LEDGER.md` | Conceptual entity catalogue, financial ledger invariants, privacy & indexing | Present |
| `Doc/05_API_AND_SDK_SPECIFICATION.md` | `/v1` API groups, error envelope, webhook rules, JS publisher SDK spec | Present |
| `Doc/06_AD_DELIVERY_AND_MEASUREMENT.md` | Eligibility pipeline, rules-based selection, event lifecycle, billing qualification | Present |
| `Doc/07_SECURITY_PRIVACY_COMPLIANCE_FRAUD.md` | Threat model, RBAC/MFA, creative/destination security, privacy, fraud, compliance | Present |
| `Doc/08_DEVOPS_SRE_QA.md` | Environments, CI/CD, observability, SLOs, backup/DR, testing strategy, runbooks | Present |
| `Doc/09_ROADMAP_ACCEPTANCE_AND_RISKS.md` | Phased roadmap, MVP acceptance checklist, launch blockers, risk register | Present |
| `Doc/10_REFERENCES_AND_GLOSSARY.md` | Reference standards, IWin proposal summary, glossary, 32 open decisions | Present |

### Missing / External Documents Noted
- **IWin Product Proposal** (referenced in `AARISE_ONE_Ads_Master_Development_Prompt_v1.0.md` §2 and `Doc/10_REFERENCES_AND_GLOSSARY.md` §2): Not present as a separate file in the workspace; its relevant ad-zone rules and restrictions are summarized in `Doc/10_REFERENCES_AND_GLOSSARY.md` §2 and the Master Prompt §5.10.
- **Repository `README.md` / `AGENTS.md`**: Not present in the workspace root yet.

---

## 3. Existing Repository & Environment Audit

### 3.1 Codebase & Infrastructure
- **Folder structure:** Only `.git/`, `Doc/`, and `AARISE_ONE_Ads_Master_Development_Prompt_v1.0.md`.
- **Frontend / Backend / API:** None (`0` files).
- **Database / ORM / Migrations:** None (`0` schemas, `0` migrations).
- **Authentication / Organizations:** None.
- **UI Component Library / Design System:** None.
- **Testing Framework / Baseline Tests:** None (`0` tests; no test runner configured).
- **CI/CD & Deployment Config:** None.
- **Environment Variables:** None (`.env.example` not yet created).

### 3.2 Local Toolchain Audit
Verified on Windows host:
- **Node.js:** `v24.19.0` (available)
- **npm / npx:** `11.17.0` via `npm.cmd` / `npx.cmd` (Note: `npm.ps1` is blocked by Windows PowerShell execution policy; `.cmd` wrappers work cleanly).
- **Python:** `3.12.13` (available)
- **pnpm:** Not installed globally.
- **Docker:** Not installed / not on PATH.
- **PostgreSQL (`psql`):** Not installed locally / not on PATH.

---

## 4. Critical Technical, Security, and Financial Gaps

1. **No Database Runtime Locally:** Without `docker` or `psql` on PATH, local disposable database testing requires either an in-process PostgreSQL engine (e.g., `@electric-sql/pglite` with Drizzle ORM `pg-core`) or a provisioned PostgreSQL instance.
2. **No Identity / Multi-Tenant Isolation Layer:** Authentication, MFA, session lifecycle, organization memberships, and org-scoped RBAC do not exist yet.
3. **No Financial Ledger or Exact Arithmetic Core:** Minor-unit integer/decimal accounting, double-entry balanced ledger transactions, idempotency keys, budget reservations, and compensating entries do not exist yet.
4. **No Ad Decision / Delivery Path or Web SDK:** Low-latency eligibility filtering, rules-based selection, signed delivery tokens, no-fill/fallback handling, and the sandboxed JS publisher SDK do not exist yet.
5. **No Event Ingestion / Deduplication / IVT Pipeline:** Idempotent event intake, signed token verification, duplicate protection, and billing qualification records do not exist yet.
6. **No Payment / Payout Provider Abstraction or Market Matrix:** Country/currency enablement matrix and provider-agnostic payment/payout adapters (with Razorpay as initial sandbox candidate) are not yet built.
7. **Unresolved Commercial & Legal Decisions:** 32 open decisions in `Doc/10_REFERENCES_AND_GLOSSARY.md` §4 (initial launch countries, currencies, min deposits/payouts, revenue share policy, tax/invoicing, Razorpay merchant eligibility) require owner confirmation before live operations.

---

## 5. Recommended Implementation Sequence

Aligned with the Master Prompt and `Doc/09_ROADMAP_ACCEPTANCE_AND_RISKS.md`:

1. **Phase 1 — Core Foundation:** Monorepo workspace (`apps/web`, `packages/contracts`, `packages/database`, `packages/domain`, `packages/auth`, `packages/observability`, `packages/testing`), TypeScript strict config, Drizzle `pg-core` schema + PGlite/PostgreSQL harness, auth & sessions, organizations/memberships, RBAC, audit logging, shared UI design system, CI/test setup.
2. **Phase 2 — Advertiser Platform:** Advertiser profile & verification workflow, campaign CRUD/versioning/duplication, CPC/CPM/fixed-placement models, budget & timezone-aware scheduling, creative upload/validation/versioning/preview, campaign & creative submission.
3. **Phase 3 — Publisher Platform:** Publisher profile & verification, property registration (website/app), domain ownership verification (DNS TXT / HTML file / meta tag), ad unit/placement hierarchy, category/advertiser blocking, test mode, publisher dashboard & integration docs.
4. **Phase 4 — Ad Delivery Engine:** Low-latency `/v1/delivery/requests` decision service, 12-step eligibility pipeline, rules-based selection behind an auction-ready interface, pacing & budget reservation checks, frequency capping, signed delivery tokens, no-fill & house-ad fallback, emergency pause propagation.
5. **Phase 5 — Publisher SDK & IWin Integration:** Lightweight async `sdk-web` (`aarise.js`), safe DOM rendering (no arbitrary advertiser JS), "Sponsored"/"Advertisement" labelling, render/impression/click tracking, CSP compatibility, and `iwin-adapter` with Student/Institute Portal contexts and strict no-ad zone & academic-data isolation enforcement.
6. **Phase 6 — Measurement, Billing & Financial Ledger:** `/v1/events/batch` ingestion, deduplication, IVT rules, billing qualification records, exact minor-unit arithmetic, immutable double-entry ledger, advertiser wallet (available/reserved/spent), payment provider adapter (sandbox), publisher effective-dated revenue share, refunds/compensating entries, payout workflow & reconciliation.
7. **Phase 7 — Admin, Security & Analytics:** Separate Admin Portal, review queues (advertiser, property, campaign, creative/destination), fraud console, finance console, emergency kill switches, market enablement matrix, support/dispute tickets, notifications, reporting dashboards.
8. **Phase 8 — QA, Hardening & Pilot Readiness:** Full unit/integration/contract/E2E/tenant-isolation/ledger-reconciliation/security/load tests, operational runbooks, backup/restore verification, and pilot readiness checklist.
