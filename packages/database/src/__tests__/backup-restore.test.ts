import { beforeAll, describe, expect, it } from "vitest";
import {
  applyMigrationsToPglite,
  createTestPgliteClient,
  marketEnablement,
  revenueShareAgreements,
  seedSandboxBaseline,
} from "@aarise/database";

describe("Phase 8 Disaster Recovery — Backup & Restore Verification (PGlite)", () => {
  it("exports database state, restores into a fresh disposable instance, and verifies schema & data", async () => {
    const source = createTestPgliteClient();
    await applyMigrationsToPglite(source.client);
    await seedSandboxBaseline(source.db);

    const srcMarkets = await source.db.select().from(marketEnablement);
    const srcRevShares = await source.db.select().from(revenueShareAgreements);
    expect(srcMarkets.length).toBe(2);
    expect(srcRevShares.length).toBe(1);

    // Export PGlite data directory tarball (equivalent to physical backup)
    const backupBlob = await source.client.dumpDataDir("gzip");
    expect(backupBlob.size).toBeGreaterThan(0);

    // Restore into a brand-new disposable PGlite instance
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const schema = await import("@aarise/database");

    const restoredClient = new PGlite({ loadDataDir: backupBlob });
    const restoredDb = drizzle(restoredClient, { schema });

    const restoredMarkets = await restoredDb.select().from(marketEnablement);
    const restoredRevShares = await restoredDb.select().from(revenueShareAgreements);

    expect(restoredMarkets.length).toBe(srcMarkets.length);
    expect(restoredRevShares.length).toBe(srcRevShares.length);
    expect(restoredRevShares[0]?.publisherShareBps).toBe(7000);
  });
});
