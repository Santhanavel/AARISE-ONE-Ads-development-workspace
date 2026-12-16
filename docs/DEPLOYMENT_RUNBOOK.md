# AARISE ONE Ads — Deployment & Operational Runbook

**Important:** Do NOT deploy to VPS, apply migrations to shared/production DBs, or enable live payments/payouts without explicit human approval.

---

## 1. Environment Separation
Maintain separate `.env` files for `development`, `test`, `staging`, and `production`:
- `staging` and `production` enforce `COOKIE_SECURE=true`, strong `SESSION_SECRET` (`>=32` chars), strong `MFA_ENCRYPTION_KEY` (`>=32` chars), and non-empty `DATABASE_URL` (`packages/config/src/index.ts`).
- Keep `LIVE_PAYMENTS_ENABLED=false` and `LIVE_PAYOUTS_ENABLED=false` until explicitly approved.

## 2. Build & Verification Commands
```bash
npm ci
npm run build --workspace=@aarise/sdk-web
npm run typecheck
npm test
npm run build --workspace=@aarise/web
```

## 3. Database Migration & Rollback
- Apply additive SQL migrations in `packages/database/drizzle/0000..0005` in numerical order against the target PostgreSQL database **only after backup and approval**.
- Never edit or delete historical migrations. Never roll back financial postings by deleting ledger rows; use `POST /api/v1/admin/finance/refunds` (compensating entries).

## 4. Emergency Kill Switches
- **Halt Delivery Immediately:** `POST /api/v1/admin/kill-switches` with `{ "switchKey": "delivery_service", "isHalted": true, "reason": "..." }` (requires Super Admin + MFA).
- **Halt Event Ingestion:** `{ "switchKey": "event_ingestion", "isHalted": true, "reason": "..." }`.
- **Restore Service:** Same endpoint with `"isHalted": false`.

## 5. Incident Runbooks Summary
- **Financial Reconciliation Mismatch:** Run `POST /api/v1/admin/finance/reconcile` (MFA + `finance_operator`). Freeze affected campaign/org via `POST /api/v1/admin/organizations/[orgId]/status` (`suspended`), investigate `ledger_transactions`, and issue compensating entries via `refunds`.
- **Fraud Spike / Malicious Creative:** Suspend property (`suspendPublisherProperty`) or emergency-pause campaign (`emergencyPauseCampaign`), log `fraud_case_notes`, and purge CDN cache if applicable.
- **Credential Rotation:** Add new signing key ID (`k2`) to `SigningKeyRing`, switch `activeKeyId` to `k2`, allow 5-minute delivery token TTL to expire, then retire `k1`.
