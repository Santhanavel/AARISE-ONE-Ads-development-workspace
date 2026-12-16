# Phase 8 — Financial Integrity Report

**Date:** 2026-12-16  
**Status:** Passed (Sandbox Mode; Live Payments & Payouts Strictly Disabled)

---

## 1. Verified Financial Invariants
All invariants verified in [money.test.ts](file:///d:/personal/AARISE-ONE-Ads-development-workspace/packages/domain/src/__tests__/money.test.ts), [finance.test.ts](file:///d:/personal/AARISE-ONE-Ads-development-workspace/packages/finance/src/__tests__/finance.test.ts), and [concurrency.test.ts](file:///d:/personal/AARISE-ONE-Ads-development-workspace/packages/finance/src/__tests__/concurrency.test.ts):

1. **Integer Minor-Unit Arithmetic:** Zero floating-point math; `CHECK (amount_minor > 0)` on `ledger_entries`; `CHECK (available_minor >= 0)` and `CHECK (reserved_minor >= 0)` on `advertiser_wallets`.
2. **Double-Entry Balance:** Every `ledger_transactions` row balances (`sum(debits) === sum(credits)`) within `INR`.
3. **Concurrency Safety (Measured):**
   - **10 concurrent wallet reservations** of `2,500` paise against `5,000` paise available: **exactly 2** succeeded, `availableMinor = 0`, `reservedMinor = 5,000`.
   - **20 concurrent CPC clicks** (`500` paise each) against `5,000` paise reserved: **exactly 10** billed (`5,000` paise total), **10** rejected (`CAMPAIGN_RESERVATION_EXHAUSTED`), `0` overspend.
   - **10 concurrent identical refunds** with the same `idempotencyKey`: **exactly 1** refund posted.
4. **Deduplication & IVT Isolation:** Duplicate `eventId` or `(deliveryId, eventType)` never double-bills; forged invalid-token events are audited in `diag:${eventId}` without poisoning legitimate `deliveryId` deduplication.
5. **Effective-Dated Revenue Share:** `7000` bps publisher / `3000` bps platform resolved from `revenue_share_agreements` with zero rounding drift.
6. **Reconciliation:** `runFinancialReconciliation()` returned `reconciled: true` and `findings: []` after all sequential and concurrent tests.
7. **Live Money Gate:** `LIVE_PAYMENTS_ENABLED=false` and `LIVE_PAYOUTS_ENABLED=false` enforced in config and adapters.
