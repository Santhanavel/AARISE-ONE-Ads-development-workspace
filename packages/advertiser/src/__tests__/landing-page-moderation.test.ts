import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import {
  applyMigrationsToPglite,
  creativeVersions,
  createTestPgliteClient,
  seedSandboxBaseline,
  staffRoleAssignments,
  type Database,
} from "@aarise/database";
import { createOrganization, registerUser } from "@aarise/auth";
import {
  createCampaign,
  createCreative,
  createCreativeVersion,
  listModerationQueue,
  reviewAdvertiserProfile,
  reviewCampaign,
  runCreativeLandingPageCheck,
  submitAdvertiserProfile,
  submitCampaign,
  submitCreative,
  upsertAdvertiserProfile,
} from "@aarise/advertiser";
import type { DnsResolver } from "@aarise/domain";

const publicDns: DnsResolver = {
  async resolveTxt() {
    return [];
  },
  async lookupAddresses() {
    return ["93.184.216.34"];
  },
};

describe("Stage 5 Moderation Landing-Page Verification & Audit History", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("ties landing-page checks to creative versions, preserves history, and never auto-approves", async () => {
    const ctx = { requestId: "req-lp-mod-1" };

    const staff = await registerUser(
      db,
      { email: "lp-mod@example.com", password: "StrongPassword!123", fullName: "LP Mod" },
      ctx,
    );
    await db.insert(staffRoleAssignments).values([
      { userId: staff.user.id, roleKey: "advertiser_reviewer" },
      { userId: staff.user.id, roleKey: "moderator" },
    ]);

    const advUser = await registerUser(
      db,
      { email: "lp-adv@example.com", password: "StrongPassword!123", fullName: "LP Adv" },
      ctx,
    );
    const advOrg = await createOrganization(
      db,
      advUser.user.id,
      {
        legalName: "LP Advertiser Pvt Ltd",
        displayName: "LP Advertiser",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["advertiser"],
      },
      ctx,
    );
    const advProf = await upsertAdvertiserProfile(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        entityType: "business",
        legalName: "LP Advertiser Pvt Ltd",
        displayName: "LP Advertiser",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://lpadv.example.com",
        businessCategory: "education",
        contactName: "LP Adv",
        contactEmail: "lp-adv@example.com",
        contactPhone: "+919876543210",
        addressLine1: "1 Main St",
        city: "Chennai",
        state: "TN",
        postalCode: "600001",
      },
      ctx,
    );
    await submitAdvertiserProfile(db, advOrg.organization.id, advUser.user.id, ctx);
    await reviewAdvertiserProfile(
      db,
      advProf.id,
      staff.user.id,
      ["advertiser_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    const camp = await createCampaign(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        name: "LP Campaign",
        objective: "traffic",
        pricingModel: "cpc",
        unitPriceMinor: 500,
        totalBudgetMinor: 50_000,
        dailyBudgetMinor: 10_000,
        currency: "INR",
        timezone: "Asia/Kolkata",
        startAt: new Date(Date.now() - 60_000).toISOString(),
        endAt: new Date(Date.now() + 86_400_000).toISOString(),
        targeting: {
          countries: ["IN"],
          languages: ["en"],
          devices: ["desktop"],
          contextualCategories: ["education"],
        },
      },
      ctx,
    );
    await submitCampaign(db, advOrg.organization.id, camp.id, advUser.user.id, ctx);
    await reviewCampaign(
      db,
      camp.id,
      staff.user.id,
      ["moderator"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    const { creative } = await createCreative(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        campaignId: camp.id,
        name: "LP Native Card",
        format: "native",
        headline: "TNPSC Test Series",
        body: "Practice mock tests daily.",
        ctaText: "Learn More",
        destinationUrl: "https://lpadv.example.com/v1",
      },
      ctx,
    );
    await submitCreative(db, advOrg.organization.id, creative.id, advUser.user.id, ctx);

    // Check v1 -> passed, but creative remains submitted (never auto-approved)
    const check1 = await runCreativeLandingPageCheck(
      db,
      creative.id,
      staff.user.id,
      ["moderator"],
      true,
      ctx,
      {
        dnsResolver: publicDns,
        fetchImpl: async () =>
          new Response(
            "<html><head><title>TNPSC Test Series</title><meta name='description' content='Mock tests daily.'></head></html>",
            { status: 200, headers: { "content-type": "text/html" } },
          ),
      },
    );
    expect(check1.creativeVersion).toBe(1);
    expect(check1.result.status).toBe("passed");

    // Repeated verification on v1
    const check2 = await runCreativeLandingPageCheck(
      db,
      creative.id,
      staff.user.id,
      ["moderator"],
      true,
      ctx,
      {
        dnsResolver: publicDns,
        fetchImpl: async () =>
          new Response("<html><head><title>Not Found</title></head></html>", {
            status: 404,
            headers: { "content-type": "text/html" },
          }),
      },
    );
    expect(check2.result.status).toBe("failed");

    // Create v2 with updated URL and re-submit
    await createCreativeVersion(
      db,
      advOrg.organization.id,
      creative.id,
      advUser.user.id,
      {
        headline: "TNPSC Test Series v2",
        body: "Practice mock tests daily.",
        ctaText: "Enroll Now",
        destinationUrl: "https://lpadv.example.com/v2",
      },
      ctx,
    );
    await submitCreative(db, advOrg.organization.id, creative.id, advUser.user.id, ctx);

    const check3 = await runCreativeLandingPageCheck(
      db,
      creative.id,
      staff.user.id,
      ["moderator"],
      true,
      ctx,
      {
        dnsResolver: publicDns,
        fetchImpl: async () =>
          new Response(
            "<html><head><title>TNPSC Test Series v2</title></head></html>",
            { status: 200, headers: { "content-type": "text/html" } },
          ),
      },
    );
    expect(check3.creativeVersion).toBe(2);
    expect(check3.result.status).toBe("passed");

    // Verify moderation queue returns creative still pending + all 3 historical checks
    const queue = await listModerationQueue(db, ["moderator"], true);
    const queuedCreative = queue.creatives.find((c) => c.id === creative.id);
    expect(queuedCreative).toBeDefined();
    expect(queuedCreative?.approvalStatus).toBe("submitted");
    expect(queuedCreative?.landingPageChecks?.length).toBe(3);
    expect((queuedCreative?.latestLandingPageCheck as { creativeVersion?: number })?.creativeVersion).toBe(2);

    // Destination URL change without version increment invalidates earlier check (tuple mismatch)
    await db
      .update(creativeVersions)
      .set({ destinationUrl: "https://lpadv.example.com/changed-without-bump" })
      .where(
        and(
          eq(creativeVersions.creativeId, creative.id),
          eq(creativeVersions.versionNumber, 2),
        ),
      );
    const queueAfterUrlChange = await listModerationQueue(db, ["moderator"], true);
    const staleCreative = queueAfterUrlChange.creatives.find((c) => c.id === creative.id);
    expect(staleCreative?.latestLandingPageCheck).toBeNull();
    expect(staleCreative?.landingPageChecks?.every((c) => c.isStale === true)).toBe(true);

    // Unauthorized (non-staff) & MFA-disabled requests are rejected
    await expect(
      runCreativeLandingPageCheck(db, creative.id, advUser.user.id, [], false, ctx),
    ).rejects.toThrow();
    await expect(
      runCreativeLandingPageCheck(db, creative.id, staff.user.id, ["moderator"], false, ctx),
    ).rejects.toThrow();
  });
});
