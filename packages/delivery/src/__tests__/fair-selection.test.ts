import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import {
  applyMigrationsToPglite,
  campaigns,
  createTestPgliteClient,
  seedSandboxBaseline,
  staffRoleAssignments,
  type Database,
} from "@aarise/database";
import { createOrganization, registerUser } from "@aarise/auth";
import {
  createCampaign,
  createCreative,
  reviewAdvertiserProfile,
  reviewCampaign,
  reviewCreative,
  submitAdvertiserProfile,
  submitCampaign,
  submitCreative,
  upsertAdvertiserProfile,
} from "@aarise/advertiser";
import {
  createAdUnit,
  createProperty,
  createVerificationChallenge,
  reviewAdUnit,
  reviewPublisherProfile,
  reviewPublisherProperty,
  submitAdUnit,
  submitPropertyForReview,
  submitPublisherProfile,
  upsertPublisherProfile,
  verifyPropertyOwnership,
} from "@aarise/publisher";
import {
  decideAd,
  RulesBasedAdSelector,
  type EligibleCandidate,
  type SigningKeyRing,
} from "@aarise/delivery";

const KEY_RING: SigningKeyRing = {
  activeKeyId: "k1",
  keys: { k1: "fair-selection-test-key-at-least-32-bytes" },
};

describe("Phase 7 Fair Campaign Selection (No Starvation Across 10+ Campaigns)", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("RulesBasedAdSelector prioritizes fixed_placement and prevents starvation across 10+ candidates", () => {
    const selector = new RulesBasedAdSelector();
    const adUnitId = "unit-1";

    const candidates: EligibleCandidate[] = Array.from({ length: 12 }, (_, idx) => ({
      campaignId: `camp-${String(idx).padStart(2, "0")}`,
      advertiserOrgId: "org-adv",
      pricingModel: idx === 11 ? "fixed_placement" : "cpc",
      fixedPlacementRef: idx === 11 ? adUnitId : null,
      unitPriceMinor: 500,
      totalBudgetMinor: 100_000,
      dailyBudgetMinor: 20_000,
      creativeId: `cr-${idx}`,
      creativeVersion: 1,
      format: "image_banner",
      headline: `Ad ${idx}`,
      body: "Body",
      ctaText: "Click",
      destinationUrl: "https://example.com",
      assetId: null,
      deliveriesToday: 0,
    }));

    const fixedWinner = selector.select(candidates, { adUnitId, placementType: "banner" });
    expect(fixedWinner?.campaignId).toBe("camp-11");

    const nonFixed = candidates.slice(0, 10);
    const counts = new Map<string, number>();
    for (let i = 0; i < 30; i += 1) {
      const winner = selector.select(nonFixed, { adUnitId, placementType: "banner" })!;
      counts.set(winner.campaignId, (counts.get(winner.campaignId) ?? 0) + 1);
      winner.deliveriesToday = (winner.deliveriesToday ?? 0) + 1;
    }

    expect(counts.size).toBe(10);
    for (const c of counts.values()) {
      expect(c).toBe(3);
    }
  });

  it("rotates fairly across 10 simultaneously eligible live campaigns in DB under sequential & concurrent requests", async () => {
    const ctx = { requestId: "req-fair-1" };

    const staff = await registerUser(
      db,
      {
        email: "fair-admin@example.com",
        password: "StrongPassword!123",
        fullName: "Fair Admin",
      },
      ctx,
    );
    await db.insert(staffRoleAssignments).values([
      { userId: staff.user.id, roleKey: "advertiser_reviewer" },
      { userId: staff.user.id, roleKey: "publisher_reviewer" },
      { userId: staff.user.id, roleKey: "moderator" },
    ]);

    const pubUser = await registerUser(
      db,
      {
        email: "fair-pub@example.com",
        password: "StrongPassword!123",
        fullName: "Fair Pub",
      },
      ctx,
    );
    const pubOrg = await createOrganization(
      db,
      pubUser.user.id,
      {
        legalName: "Fair Publisher Pvt Ltd",
        displayName: "Fair Publisher",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["publisher"],
      },
      ctx,
    );
    const pubProfile = await upsertPublisherProfile(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        entityType: "business",
        legalName: "Fair Publisher Pvt Ltd",
        displayName: "Fair Publisher",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://fair-site.example.com",
        publisherCategory: "technology",
        contactName: "Fair Pub",
        contactEmail: "fair-pub@example.com",
        contactPhone: "+919876543211",
        addressLine1: "2 Main St",
        city: "Bengaluru",
        state: "KA",
        postalCode: "560001",
      },
      ctx,
    );
    await submitPublisherProfile(db, pubOrg.organization.id, pubUser.user.id, ctx);
    await reviewPublisherProfile(
      db,
      pubProfile.id,
      staff.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    const prop = await createProperty(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        propertyType: "website",
        displayName: "Fair Site",
        domainOrPackage: "fair-site.example.com",
        category: "technology",
        audienceContext: "general",
        countryCodes: ["IN"],
        languages: ["en"],
      },
      ctx,
    );
    const challenge = await createVerificationChallenge(
      db,
      pubOrg.organization.id,
      prop.id,
      pubUser.user.id,
      { method: "dns_txt" },
      ctx,
    );
    await verifyPropertyOwnership(
      db,
      pubOrg.organization.id,
      prop.id,
      pubUser.user.id,
      { challengeId: challenge.id },
      ctx,
      {
        dnsResolver: {
          async resolveTxt() {
            return [[`aarise-ads-verification=${challenge.token}`]];
          },
          async lookupAddresses() {
            return ["93.184.216.34"];
          },
        },
      },
    );
    await submitPropertyForReview(db, pubOrg.organization.id, prop.id, pubUser.user.id, ctx);
    await reviewPublisherProperty(
      db,
      prop.id,
      staff.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    const unit = await createAdUnit(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        propertyId: prop.id,
        name: "Fair Leaderboard",
        placementType: "banner",
        supportedFormats: ["image_banner"],
        width: 728,
        height: 90,
        isResponsive: true,
        deviceTargets: ["desktop"],
        label: "Advertisement",
        testModeEnabled: true,
      },
      ctx,
    );
    await submitAdUnit(db, pubOrg.organization.id, unit.id, pubUser.user.id, ctx);
    await reviewAdUnit(
      db,
      unit.id,
      staff.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    const advUser = await registerUser(
      db,
      {
        email: "fair-adv@example.com",
        password: "StrongPassword!123",
        fullName: "Fair Adv",
      },
      ctx,
    );
    const advOrg = await createOrganization(
      db,
      advUser.user.id,
      {
        legalName: "Fair Advertiser Pvt Ltd",
        displayName: "Fair Advertiser",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["advertiser"],
      },
      ctx,
    );
    const advProfile = await upsertAdvertiserProfile(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        entityType: "business",
        legalName: "Fair Advertiser Pvt Ltd",
        displayName: "Fair Advertiser",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://fairadv.example.com",
        businessCategory: "technology",
        contactName: "Fair Adv",
        contactEmail: "fair-adv@example.com",
        contactPhone: "+919876543210",
        addressLine1: "1 Main St",
        city: "Bengaluru",
        state: "KA",
        postalCode: "560001",
      },
      ctx,
    );
    await submitAdvertiserProfile(db, advOrg.organization.id, advUser.user.id, ctx);
    await reviewAdvertiserProfile(
      db,
      advProfile.id,
      staff.user.id,
      ["advertiser_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    const now = new Date();
    const startAt = new Date(now.getTime() - 60_000).toISOString();
    const endAt = new Date(now.getTime() + 86_400_000).toISOString();

    for (let i = 0; i < 10; i += 1) {
      const camp = await createCampaign(
        db,
        advOrg.organization.id,
        advUser.user.id,
        {
          name: `Fair Campaign ${i}`,
          objective: "traffic",
          pricingModel: "cpc",
          unitPriceMinor: 500,
          totalBudgetMinor: 100_000,
          dailyBudgetMinor: 20_000,
          currency: "INR",
          timezone: "Asia/Kolkata",
          startAt,
          endAt,
          targeting: {
            countries: ["IN"],
            languages: ["en"],
            devices: ["desktop"],
            contextualCategories: ["general"],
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
      await db
        .update(campaigns)
        .set({ fundingStatus: "sandbox_funded", activationStatus: "active" })
        .where(eq(campaigns.id, camp.id));

      const { creative } = await createCreative(
        db,
        advOrg.organization.id,
        advUser.user.id,
        {
          campaignId: camp.id,
          name: `Fair Creative ${i}`,
          format: "image_banner",
          headline: `Headline ${i}`,
          body: "Body",
          ctaText: "Learn More",
          destinationUrl: "https://example.com/offer",
        },
        ctx,
      );
      await submitCreative(db, advOrg.organization.id, creative.id, advUser.user.id, ctx);
      await reviewCreative(
        db,
        creative.id,
        staff.user.id,
        ["moderator"],
        true,
        { decision: "approve", reasonCode: "OK", notes: "Approved" },
        ctx,
      );
    }

    const servedCreatives = new Set<string>();
    for (let i = 0; i < 10; i += 1) {
      const res = await decideAd(
        db,
        {
          publisherId: pubOrg.organization.id,
          propertyId: prop.id,
          adUnitId: unit.id,
          sdkVersion: "1.1.0",
          supportedFormats: ["image_banner"],
          contextCategory: "general",
          language: "en",
          countryCode: "IN",
          deviceClass: "desktop",
          placementContext: "general",
          consentSignals: { contextualOnly: true, personalizationAllowed: false },
          testMode: true,
          requestNonce: crypto.randomUUID(),
          requestTimestamp: new Date().toISOString(),
        },
        { keyRing: KEY_RING, frequencySalt: "fair-salt" },
      );
      expect(res.decision).toBe("filled");
      if (res.decision === "filled" && res.ad) {
        servedCreatives.add(res.ad.creativeId);
      }
    }

    // All 10 distinct campaigns/creatives must have been served once each (zero starvation)
    expect(servedCreatives.size).toBe(10);

    // Concurrent burst of 10 requests
    const concurrentResults = await Promise.all(
      Array.from({ length: 10 }, () =>
        decideAd(
          db,
          {
            publisherId: pubOrg.organization.id,
            propertyId: prop.id,
            adUnitId: unit.id,
            sdkVersion: "1.1.0",
            supportedFormats: ["image_banner"],
            contextCategory: "general",
            language: "en",
            countryCode: "IN",
            deviceClass: "desktop",
            placementContext: "general",
            consentSignals: { contextualOnly: true, personalizationAllowed: false },
            testMode: true,
            requestNonce: crypto.randomUUID(),
            requestTimestamp: new Date().toISOString(),
          },
          { keyRing: KEY_RING, frequencySalt: "fair-salt" },
        ),
      ),
    );
    expect(concurrentResults.every((r) => r.decision === "filled")).toBe(true);
  });
});
