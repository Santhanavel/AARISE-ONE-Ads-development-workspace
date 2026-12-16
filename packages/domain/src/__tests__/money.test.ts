import { describe, expect, it } from "vitest";
import {
  addMoney,
  allocateRevenueShare,
  assertBalancedLedgerEntries,
  createMoney,
  formatMoney,
  sanitizeAuditMetadata,
  subtractMoney,
} from "@aarise/domain";

describe("Money & Ledger Primitives", () => {
  it("enforces integer minor units and rejects floating-point numbers", () => {
    expect(() => createMoney(10.5, "INR")).toThrow(/safe integer/);
    expect(createMoney(1500, "INR")).toEqual({ amountMinor: 1500, currency: "INR" });
  });

  it("performs currency-safe addition and subtraction", () => {
    const a = createMoney(5000, "INR");
    const b = createMoney(2500, "INR");
    expect(addMoney(a, b)).toEqual({ amountMinor: 7500, currency: "INR" });
    expect(subtractMoney(a, b)).toEqual({ amountMinor: 2500, currency: "INR" });
    expect(formatMoney(a)).toBe("INR 50.00");

    const usd = createMoney(100, "USD");
    expect(() => addMoney(a, usd)).toThrow(/Currency mismatch/);
  });

  it("allocates 70/30 revenue share in basis points with zero rounding drift", () => {
    const gross = createMoney(101, "INR"); // 1.01 INR (odd minor unit)
    const split = allocateRevenueShare(gross, 7000, 3000);
    expect(split.publisher.amountMinor).toBe(70);
    expect(split.platform.amountMinor).toBe(31);
    expect(split.publisher.amountMinor + split.platform.amountMinor).toBe(101);
  });

  it("enforces balanced double-entry ledger transactions", () => {
    expect(() =>
      assertBalancedLedgerEntries([
        { accountId: "adv_avail", direction: "debit", money: createMoney(1000, "INR") },
        { accountId: "adv_reserved", direction: "credit", money: createMoney(1000, "INR") },
      ]),
    ).not.toThrow();

    expect(() =>
      assertBalancedLedgerEntries([
        { accountId: "adv_avail", direction: "debit", money: createMoney(1000, "INR") },
        { accountId: "adv_reserved", direction: "credit", money: createMoney(999, "INR") },
      ]),
    ).toThrow(/Unbalanced ledger transaction/);

    expect(() =>
      assertBalancedLedgerEntries([
        { accountId: "adv_avail", direction: "debit", money: createMoney(1000, "INR") },
        { accountId: "adv_reserved", direction: "credit", money: createMoney(1000, "USD") },
      ]),
    ).toThrow(/Mixed currencies/);
  });

  it("redacts sensitive keys in audit metadata", () => {
    const clean = sanitizeAuditMetadata({
      email: "user@example.com",
      password: "super-secret-password",
      nested: { token: "abc", ok: true },
    });
    expect(clean).toEqual({
      email: "user@example.com",
      password: "[REDACTED]",
      nested: { token: "[REDACTED]", ok: true },
    });
  });
});
