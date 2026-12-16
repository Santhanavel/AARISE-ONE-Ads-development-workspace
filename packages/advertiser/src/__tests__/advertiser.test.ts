import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { CreateCampaignSchema } from "@aarise/contracts";
import {
  applyMigrationsToPglite,
  createTestPgliteClient,
  seedSandboxBaseline,
  staffRoleAssignments,
  type Database,
} from "@aarise/database";
import { createOrganization, registerUser } from "@aarise/auth";
import { LocalPrivateStorageAdapter, SandboxMalwareScanner } from "@aarise/domain";
import {
  createCampaign,
  createCreative,
  createCreativeVersion,
  duplicateCampaign,
  getCampaignDetail,
  listCampaigns,
  reviewAdvertiserProfile,
  reviewCampaign,
  reviewCreative,
  submitAdvertiserProfile,
  submitCampaign,
  submitCreative,
  updateCampaign,
  uploadCreativeAsset,
  upsertAdvertiserProfile,
} from "@aarise/advertiser";

function makeMinimalPng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(32);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

describe("Phase 2 Advertiser Platform, Moderation & Tenant Isolation", () => {
  let db: Database;
  const storage = new LocalPrivateStorageAdapter(
    path.resolve(process.cwd(), ".aarise-private-storage-test"),
  );
  const scanner = new SandboxMalwareScanner();

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("validates CPC, CPM, Fixed Placement, and IANA timezone scheduling rules", () => {
    const futureStart = new Date(Date.now() + 3600_000).toISOString();
    const futureEnd = new Date(Date.now() + 86400_000).toISOString();

    // Valid CPC
    expect(() =>
      CreateCampaignSchema.parse({
        name: "CPC Test",
        objective: "traffic",
        pricingModel: "cpc",
        currency: "INR",
        unitPriceMinor: 500,
        totalBudgetMinor: 50000,
        dailyBudgetMinor: 10000,
        startAt: futureStart,
        endAt: futureEnd,
        timezone: "Asia/Kolkata",
      }),
    ).not.toThrow();

    // Invalid fixed_placement (totalBudgetMinor !== unitPriceMinor)
    expect(() =>
      CreateCampaignSchema.parse({
        name: "Fixed Test",
        objective: "awareness",
        pricingModel: "fixed_placement",
        currency: "INR",
        unitPriceMinor: 50000,
        totalBudgetMinor: 60000,
        fixedPlacementRef: "slot_1",
        startAt: futureStart,
        endAt: futureEnd,
        timezone: "Asia/Kolkata",
      }),
    ).toThrow();

    // Invalid timezone
    expect(() =>
      CreateCampaignSchema.parse({
        name: "TZ Test",
        objective: "awareness",
        pricingModel: "cpm",
        currency: "INR",
        unitPriceMinor: 1500,
        totalBudgetMinor: 20000,
        startAt: futureStart,
        endAt: futureEnd,
        timezone: "Invalid/Zone",
      }),
    ).toThrow(/IANA timezone/);
  });

  it("executes end-to-end advertiser onboarding, campaign versioning, creative upload, moderation, and tenant isolation", async () => {
    const ctx = { requestId: "req-p2-1" };

    const advUser = await registerUser(
      db,
      { email: "adv1@example.com", password: "StrongPassword123!", fullName: "Adv One" },
      ctx,
    );
    const otherUser = await registerUser(
      db,
      { email: "adv2@example.com", password: "StrongPassword123!", fullName: "Adv Two" },
      ctx,
    );
    const modUser = await registerUser(
      db,
      { email: "mod@example.com", password: "StrongPassword123!", fullName: "Moderator" },
      ctx,
    );

    // Grant staff roles to modUser and advUser (to test self-approval block)
    await db.insert(staffRoleAssignments).values([
      { userId: modUser.user.id, roleKey: "advertiser_reviewer" },
      { userId: modUser.user.id, roleKey: "moderator" },
      { userId: advUser.user.id, roleKey: "moderator" },
    ]);

    const org1 = await createOrganization(
      db,
      advUser.user.id,
      {
        legalName: "EdTech India Pvt Ltd",
        displayName: "EdTech India",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["advertiser"],
      },
      ctx,
    );

    const org2 = await createOrganization(
      db,
      otherUser.user.id,
      {
        legalName: "Other Brand Pvt Ltd",
        displayName: "Other Brand",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["advertiser"],
      },
      ctx,
    );

    // 1. Advertiser profile & verification
    const profile = await upsertAdvertiserProfile(
      db,
      org1.organization.id,
      advUser.user.id,
      {
        entityType: "business",
        legalName: "EdTech India Pvt Ltd",
        displayName: "EdTech India",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://edtech.example.com",
        businessCategory: "Education",
        contactName: "Adv One",
        contactEmail: "adv1@example.com",
        contactPhone: "+919876543210",
        addressLine1: "123 MG Road",
        city: "Bengaluru",
        state: "KA",
        postalCode: "560001",
      },
      ctx,
    );
    expect(profile.verificationStatus).toBe("draft");

    const submittedProfile = await submitAdvertiserProfile(
      db,
      org1.organization.id,
      advUser.user.id,
      ctx,
    );
    expect(submittedProfile.verificationStatus).toBe("pending_review");

    // MFA required for staff review
    await expect(
      reviewAdvertiserProfile(
        db,
        profile.id,
        modUser.user.id,
        ["advertiser_reviewer"],
        false,
        { decision: "approve", reasonCode: "KYC_OK", notes: "Verified" },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "MFA_REQUIRED", statusCode: 403 });

    const approvedProfile = await reviewAdvertiserProfile(
      db,
      profile.id,
      modUser.user.id,
      ["advertiser_reviewer"],
      true,
      { decision: "approve", reasonCode: "KYC_OK", notes: "Verified" },
      ctx,
    );
    expect(approvedProfile.verificationStatus).toBe("approved");

    // 2. Campaign creation (CPC), versioning & duplication
    const futureStart = new Date(Date.now() + 3600_000).toISOString();
    const futureEnd = new Date(Date.now() + 86400_000 * 5).toISOString();

    const camp = await createCampaign(
      db,
      org1.organization.id,
      advUser.user.id,
      {
        name: "JEE Prep Campaign",
        objective: "traffic",
        pricingModel: "cpc",
        currency: "INR",
        unitPriceMinor: 500,
        totalBudgetMinor: 100_000,
        dailyBudgetMinor: 20_000,
        startAt: futureStart,
        endAt: futureEnd,
        timezone: "Asia/Kolkata",
        targeting: {
          countries: ["IN"],
          languages: ["en"],
          devices: ["desktop", "mobile"],
          contextualCategories: ["education"],
        },
      },
      ctx,
    );
    expect(camp.approvalStatus).toBe("draft");
    expect(camp.fundingStatus).toBe("unfunded");

    const updatedCamp = await updateCampaign(
      db,
      org1.organization.id,
      camp.id,
      advUser.user.id,
      { totalBudgetMinor: 150_000, budgetChangeReason: "Increased launch budget" },
      ctx,
    );
    expect(updatedCamp.currentVersion).toBe(2);

    const detail = await getCampaignDetail(db, org1.organization.id, camp.id, advUser.user.id);
    expect(detail.versions.length).toBe(2);
    expect(detail.budgetHistory.length).toBe(2);

    await submitCampaign(db, org1.organization.id, camp.id, advUser.user.id, ctx);

    // Self-approval forbidden even if user holds staff moderator role
    await expect(
      reviewCampaign(
        db,
        camp.id,
        advUser.user.id,
        ["moderator"],
        true,
        { decision: "approve", reasonCode: "OK", notes: "Self" },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "SELF_APPROVAL_FORBIDDEN", statusCode: 403 });

    const approvedCamp = await reviewCampaign(
      db,
      camp.id,
      modUser.user.id,
      ["moderator"],
      true,
      { decision: "approve", reasonCode: "POLICY_OK", notes: "Approved" },
      ctx,
    );
    expect(approvedCamp.approvalStatus).toBe("approved");
    // Independent dimensions preserved: approved does NOT mean funded or active!
    expect(approvedCamp.fundingStatus).toBe("unfunded");
    expect(approvedCamp.activationStatus).toBe("inactive");

    // Duplicate resets approval & funding
    const copy = await duplicateCampaign(db, org1.organization.id, camp.id, advUser.user.id, ctx);
    expect(copy.approvalStatus).toBe("draft");
    expect(copy.fundingStatus).toBe("unfunded");

    // 3. Creative asset upload, creative versioning & moderation
    const asset = await uploadCreativeAsset(
      db,
      org1.organization.id,
      advUser.user.id,
      { fileName: "banner.png", mimeType: "image/png", buffer: makeMinimalPng(728, 90) },
      storage,
      scanner,
      ctx,
    );
    expect(asset.width).toBe(728);

    const { creative } = await createCreative(
      db,
      org1.organization.id,
      advUser.user.id,
      {
        campaignId: camp.id,
        name: "Leaderboard Banner",
        format: "image_banner",
        headline: "Master Physics Today",
        body: "Structured practice tests and study guides.",
        ctaText: "Explore",
        destinationUrl: "https://edtech.example.com/physics",
        assetId: asset.id,
      },
      ctx,
    );

    const v2 = await createCreativeVersion(
      db,
      org1.organization.id,
      creative.id,
      advUser.user.id,
      {
        headline: "Master Physics & Math",
        body: "Structured practice tests and study guides.",
        ctaText: "Start Free",
        destinationUrl: "https://edtech.example.com/physics",
        assetId: asset.id,
      },
      ctx,
    );
    expect(v2.creative.currentVersion).toBe(2);

    await submitCreative(db, org1.organization.id, creative.id, advUser.user.id, ctx);
    const rejectedCreative = await reviewCreative(
      db,
      creative.id,
      modUser.user.id,
      ["moderator"],
      true,
      { decision: "reject", reasonCode: "CLAIM_CHECK", notes: "Clarify offer terms" },
      ctx,
    );
    expect(rejectedCreative.approvalStatus).toBe("rejected");

    // 4. Cross-tenant isolation: org2 / otherUser cannot access org1 campaigns or creatives
    await expect(
      listCampaigns(db, org1.organization.id, otherUser.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      getCampaignDetail(db, org1.organization.id, camp.id, otherUser.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      createCreative(
        db,
        org2.organization.id,
        otherUser.user.id,
        {
          campaignId: camp.id, // belongs to org1!
          name: "IDOR Attempt",
          format: "text",
          headline: "Hijack",
          body: "Attempting cross-tenant link",
          ctaText: "Click",
          destinationUrl: "https://other.example.com",
        },
        ctx,
      ),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});
