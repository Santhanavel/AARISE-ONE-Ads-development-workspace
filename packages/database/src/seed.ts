import { sql } from "drizzle-orm";
import type { Database } from "./client";
import { marketEnablement, revenueShareAgreements } from "./schema";

/**
 * Seeds the approved sandbox baseline:
 * - India (IN) enabled for sandbox onboarding & delivery with INR only
 * - USD disabled
 * - Live payments & live payouts strictly disabled
 * - Default sandbox revenue share: 70% publisher (7000 bps) / 30% platform (3000 bps)
 */
export async function seedSandboxBaseline(db: Database): Promise<void> {
  await db
    .insert(marketEnablement)
    .values([
      {
        countryCode: "IN",
        countryName: "India",
        isEnabled: true,
        advertiserOnboardingAllowed: true,
        publisherOnboardingAllowed: true,
        deliveryAllowed: true,
        defaultCurrency: "INR",
        supportedCurrencies: ["INR"],
        livePaymentsEnabled: false,
        livePayoutsEnabled: false,
      },
      {
        countryCode: "US",
        countryName: "United States",
        isEnabled: false,
        advertiserOnboardingAllowed: false,
        publisherOnboardingAllowed: false,
        deliveryAllowed: false,
        defaultCurrency: "USD",
        supportedCurrencies: [],
        livePaymentsEnabled: false,
        livePayoutsEnabled: false,
      },
    ])
    .onConflictDoNothing();

  const existingGlobal = await db
    .select({ id: revenueShareAgreements.id })
    .from(revenueShareAgreements)
    .where(sql`${revenueShareAgreements.scopeType} = 'global'`)
    .limit(1);

  if (existingGlobal.length === 0) {
    await db.insert(revenueShareAgreements).values({
      scopeType: "global",
      scopeId: null,
      publisherShareBps: 7000,
      platformShareBps: 3000,
      currency: "INR",
      effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
      effectiveTo: null,
      isSandbox: true,
    });
  }
}
