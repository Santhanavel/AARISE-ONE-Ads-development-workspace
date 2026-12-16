# Phase 8 — Security Assessment (Reconciled)

**Date:** 2026-12-16  
**Scope:** Full repository audit across all 13 workspaces, `/v1` APIs, SDK, IWin adapter, and production dependencies.

---

## 1. Security Controls Implemented & Verified

| Domain | Control | Status | Evidence |
|---|---|---|---|
| Authentication | `scrypt` password hashing, SHA-256 hashed opaque sessions, AES-256-GCM encrypted TOTP MFA secrets | **Passed** | `packages/auth/src/crypto.ts`, `auth-tenant.test.ts` |
| Staff MFA & Separation of Duties | Mandatory `mfaVerifiedAt` for all staff actions; `finance_operator` cannot approve payouts; anti-self-approval | **Passed** | `packages/auth/src/rbac.ts`, `advertiser.test.ts`, `admin.test.ts` |
| Multi-Tenant Isolation | Organization-scoped queries + RBAC on every `/v1` route; cross-tenant IDOR tests | **Passed** | `auth-tenant.test.ts`, `advertiser.test.ts`, `publisher.test.ts`, `finance.test.ts`, `admin.test.ts` |
| Web Security Headers | `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy` | **Passed** | `apps/web/src/middleware.ts` |
| Creative & Upload Security | Magic-byte MIME verification, binary dimension bounds, private storage outside `public/`, `SandboxMalwareScanner` | **Passed with limitations** | `creative-security.test.ts` (Production requires ClamAV/AV service & S3) |
| Domain Verification SSRF | Bare-domain normalization, pre-flight DNS IP check blocking loopback/private/link-local/CGNAT/IPv6 | **Passed** | `domain-verification.test.ts` |
| SDK & XSS Protection | `document.createElement` + `textContent` only (no `innerHTML`/`eval`), `rel="noopener noreferrer sponsored"`, URL scheme fail-closed | **Passed** | `sdk-web.test.ts` |
| IWin Academic Privacy | `DeliveryRequestSchema.strict()`, `assertNoAcademicData()`, server + client prohibited zone blocking | **Passed** | `delivery.test.ts`, `iwin-adapter.test.ts` |

---

## 2. Dependency Vulnerability Audit (`npm audit --omit=dev --json`)

Freshly executed on 2026-12-16: **Total = 4 vulnerabilities (0 critical, 3 high, 1 moderate, 0 low)**.

| Package | Severity | Vulnerable Range | Advisory IDs | Fixed Version | Major Upgrade? | Notes |
|---|---|---|---|---|---|---|
| `drizzle-orm` | **High** | `<0.45.2` | `1116251` (`GHSA-gpj5-g38j-94v9`) | `0.45.4` | Yes (`isSemVerMajor: true`) | Parameterized queries used throughout; no user input passed to `sql.identifier()`. |
| `postcss` (via `next`) | **High** | `<=8.5.22` | `1117015`, `1124252`, `1130709`, `1139510` | `next@16.5.2` | Yes (`isSemVerMajor: true`) | Build-time CSS parsing; no untrusted user CSS processed at runtime. |
| `next` | **Moderate** | `9.3.4-canary.0 - 16.3.0-preview.10` | via `postcss` | `16.5.2` | Yes (`isSemVerMajor: true`) | Framework major upgrade tracked separately from Phase 8 readiness fixes. |
| `zod` | **High** | `<4.6.6` | `1243066` (`GHSA-mrhx-c7xc-m3w5`) | `4.6.7` | Yes (`isSemVerMajor: true`) | All API schemas enforce bounded `.max()` limits; Zod v4 upgrade tracked separately. |

**Upgrade Status:** Zero non-breaking (`isSemVerMajor: false`) fixes exist for these 4 advisories. Major upgrades (`next@16.5.2`, `drizzle-orm@0.45.4`, `zod@4.6.7`) must be executed and tested as a dedicated upgrade pass before public production launch.
