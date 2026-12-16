import type { CurrencyCode, LedgerDirection } from "@aarise/contracts";

/**
 * Exact integer minor-unit monetary value (e.g., paise for INR, cents for USD).
 * Never uses floating-point arithmetic.
 */
export interface Money {
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
}

export function createMoney(amountMinor: number, currency: CurrencyCode): Money {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new Error(`Monetary amount must be a safe integer in minor units, got: ${amountMinor}`);
  }
  return { amountMinor, currency };
}

export function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: cannot combine ${a.currency} and ${b.currency}`);
  }
}

export function addMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return createMoney(a.amountMinor + b.amountMinor, a.currency);
}

export function subtractMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return createMoney(a.amountMinor - b.amountMinor, a.currency);
}

/**
 * Allocates gross minor units according to basis points (10000 bps = 100%).
 * Guarantees publisherShare + platformShare === gross.amountMinor with zero drift.
 */
export function allocateRevenueShare(
  gross: Money,
  publisherShareBps: number,
  platformShareBps: number,
): { publisher: Money; platform: Money } {
  if (!Number.isInteger(publisherShareBps) || !Number.isInteger(platformShareBps)) {
    throw new Error("Basis points must be integers");
  }
  if (publisherShareBps < 0 || platformShareBps < 0 || publisherShareBps + platformShareBps !== 10000) {
    throw new Error(
      `Revenue share basis points must be non-negative and sum to 10000, got ${publisherShareBps} + ${platformShareBps}`,
    );
  }
  if (gross.amountMinor < 0) {
    throw new Error("Gross amount for revenue share allocation cannot be negative");
  }

  // Integer floor division using BigInt to prevent overflow on large sums
  const grossBig = BigInt(gross.amountMinor);
  const pubMinor = Number((grossBig * BigInt(publisherShareBps)) / 10000n);
  const platMinor = gross.amountMinor - pubMinor;

  return {
    publisher: createMoney(pubMinor, gross.currency),
    platform: createMoney(platMinor, gross.currency),
  };
}

export interface ProposedLedgerEntry {
  readonly accountId: string;
  readonly direction: LedgerDirection;
  readonly money: Money;
}

/**
 * Verifies double-entry accounting invariant:
 * - At least 2 entries
 * - Same currency across all entries
 * - Positive integer minor units per entry
 * - Sum(debits) === Sum(credits)
 */
export function assertBalancedLedgerEntries(entries: readonly ProposedLedgerEntry[]): void {
  if (entries.length < 2) {
    throw new Error("A ledger transaction must contain at least 2 entries");
  }
  const currency = entries[0]!.money.currency;
  let debitTotal = 0;
  let creditTotal = 0;

  for (const entry of entries) {
    if (entry.money.currency !== currency) {
      throw new Error(`Mixed currencies in ledger transaction: ${currency} vs ${entry.money.currency}`);
    }
    if (!Number.isSafeInteger(entry.money.amountMinor) || entry.money.amountMinor <= 0) {
      throw new Error(`Ledger entry amount must be a positive integer, got ${entry.money.amountMinor}`);
    }
    if (entry.direction === "debit") {
      debitTotal += entry.money.amountMinor;
    } else {
      creditTotal += entry.money.amountMinor;
    }
  }

  if (debitTotal !== creditTotal) {
    throw new Error(`Unbalanced ledger transaction: debits (${debitTotal}) !== credits (${creditTotal})`);
  }
}

export function formatMoney(money: Money): string {
  const major = (money.amountMinor / 100).toFixed(2);
  return `${money.currency} ${major}`;
}
