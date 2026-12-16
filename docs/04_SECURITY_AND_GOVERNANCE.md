# 04 — AARISE ONE Ads: Security and Governance

**Last Updated:** 2026-12-16

---

## 1. Authentication, Sessions & MFA

- **Password Hashing:** `scrypt` per-user salted hashes (`packages/auth`).
- **Sessions:** `HttpOnly`, `SameSite=Lax` signed session cookies (`aarise_session`), SHA-256 hashed tokens stored in `sessions` with expiration and explicit revocation (`POST /api/v1/auth/logout`). `COOKIE_SECURE=false` is permitted only on `http://localhost`; must be `true` in staging/production.
- **TOTP MFA:** Encrypted TOTP secrets (`MFA_ENCRYPTION_KEY`), `GET/POST /api/v1/auth/mfa/setup` and `verify`. All sensitive staff operations (`requireStaffPermission`) enforce `mfaVerifiedAt != null` server-side.

---

## 2. RBAC & Multi-Tenant Isolation

- **Organization Isolation:** Every tenant resource (`campaigns`, `creatives`, `publisher_properties`, `ad_units`, `advertiser_wallets`, `publisher_earnings`) is scoped by `organizationId` and checked server-side via `getOrgMembership` + `requireOrgPermission`. Cross-tenant IDOR access returns `403`/`404` and is verified by automated tests.
- **Staff Roles & Separation of Duties:** `super_admin`, `platform_admin`, `advertiser_moderator`, `publisher_moderator`, `finance_admin`, `finance_approver`, `fraud_analyst`, `support_agent`, `auditor`. Self-approval of moderation or financial payout actions is blocked server-side.
- **Dev-Only & IWin-Only Gating:** `POST /api/v1/dev/local-seed`, `GET /api/v1/dev/demo-ad-config`, `allowLocalDevDomain` (`localhost`), and `allowLocalDevDestination` are strictly gated on `APP_ENV === "development" && SANDBOX_MODE === true`. Self-service `POST /api/v1/organizations` blocks non-staff `"publisher"` capability registration (`403 PUBLISHER_REGISTRATION_DEFERRED`), and `/publisher/*` routes render a deferred notice to non-staff users.

---

## 3. Input, Creative, SSRF & SDK Security

- **Schema Validation:** All API inputs parsed by strict Zod schemas (`packages/contracts`); `DeliveryRequestSchema.strict()` rejects unexpected fields.
- **Creative Upload Security (`packages/domain/src/creative-security.ts`):**
  - Magic-byte verification + declared MIME match (`image/png`, `image/jpeg`, `image/webp` ≤2 MB, `50..2400px`; `video/mp4`, `video/webm` ≤10 MB).
  - `SandboxMalwareScanner` (EICAR detection) boundary before storage; production requires ClamAV/AV integration.
  - Public asset route (`/api/v1/public/assets/[assetId]`) serves assets **only** if linked to an `approved` creative, with `X-Content-Type-Options: nosniff`.
  - No arbitrary advertiser HTML or JavaScript execution.
- **SSRF, DNS Rebinding & Landing-Page Verification:** Outbound property verification and `verifyLandingPage` (`packages/domain`) validate all A/AAAA & CNAME records at every redirect hop, pin the socket connection directly to the pre-validated IP via `node:http`/`node:https` custom `lookup` (`agent: false`, bypassing proxy env vars, preserving `Host` & TLS SNI), restrict ports to `80`/`443`, block loopback/private/link-local/CGNAT/reserved/cloud metadata IPs (`169.254.169.254`, `::ffff:x.x.x.x`), enforce `5s` timeouts, `5` redirects, `512 KB` compressed+decompressed streaming byte limits, and HTML/text-only content types without executing JS. Verification checks bind to the exact `(creativeId, creativeVersion, submittedUrl)` tuple, are rate-limited, and never override mandatory human approval.
- **CSP & Headers (`apps/web/src/middleware.ts`):** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `Content-Security-Policy` (`'unsafe-eval'` enabled only when `NODE_ENV === "development"` for Next.js HMR).
- **SDK Security (`@aarise/sdk-web`):** Safe DOM APIs (`createElement`, `textContent`, zero `innerHTML`/`eval`), `rel="noopener noreferrer sponsored"`, `isSafeHttpUrl` blocking private/localhost URLs in production, and zero signing secrets in browser code.

---

## 4. IWin Academic Privacy & No-Ad Restrictions

**Mandatory, non-negotiable rules enforced in both `@aarise/iwin-adapter` and `POST /v1/delivery/requests`:**
1. **Prohibited No-Ad Zones:** Never render or deliver ads inside `mock_test`, `omr_screen`, `ai_tutor_answer`, or `ai_tutor_explanation`.
2. **Zero Academic Data Sharing:** Never transmit, profile, or target using `marks`, `score`, `examAnswers`, `readinessRank`, `syllabusProgress`, `studentId`, `rollNumber`, or private student records.

---

## 5. Financial Ledger Invariants, IVT & Governance

- **Double-Entry Ledger:** Append-only `ledger_transactions` and `ledger_entries` with `CHECK (amount_minor > 0)` and zero floating-point math. Every transaction balances (`debits === credits`) in `INR`. Corrections use compensating transactions only.
- **Concurrency & Idempotency:** Transactional conditional updates prevent negative `available_minor` / `reserved_minor` and campaign overspend. All financial mutations require `idempotencyKey`.
- **IVT & Deduplication:** Signed HMAC delivery tokens, unique `event_id` and `dedupe_key` indexes, deterministic rejection rules separated from heuristic risk scoring (no automatic fund confiscation on heuristic scores alone).
- **Human Approval Gates:** No live payments, live payouts, shared/production DB migrations, new market activation, or VPS/public deployment without explicit owner approval.
