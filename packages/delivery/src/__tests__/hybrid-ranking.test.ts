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
  computeContextualRelevanceScore,
  decideAd,
  RulesBasedAdSelector,
  type EligibleCandidate,
  type SigningKeyRing,
} from "@aarise/delivery";

const KEY_RING: SigningKeyRing = {
  activeKeyId: "k1",
  keys: { k1: "hybrid-ranking-test-key-at-least-32-bytes" },
};

function makeCandidate(overrides: Partial<EligibleCandidate>): EligibleCandidate {
  return {
    campaignId: crypto.randomUUID(),
    advertiserOrgId: "org-1",
    advertiserDisplayName: "Brand",
    pricingModel: "cpc",
    fixedPlacementRef: null,
    unitPriceMinor: 500,
    totalBudgetMinor: 100_000,
    dailyBudgetMinor: 20_000,
    creativeId: crypto.randomUUID(),
    creativeVersion: 1,
    format: "native",
    headline: "Headline",
    body: "Body copy here",
    ctaText: "Learn More",
    destinationUrl: "https://example.com",
    assetId: null,
    contextualCategories: ["education"],
    contextualTopics: [],
    excludedTopics: [],
    deliveriesToday: 0,
    ...overrides,
  };
}

describe("Stage 4 Contextual Targeting & Hybrid Ranking", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("scores contextual topic overlap, category match, and untargeted fallback deterministically", () => {
    const exactMatch = makeCandidate({
      contextualCategories: ["education"],
      contextualTopics: ["tnpsc", "upsc"],
    });
    const partialMatch = makeCandidate({
      contextualCategories: ["education"],
      contextualTopics: ["tnpsc", "banking", "railways"],
    });
    const untargeted = makeCandidate({
      contextualCategories: [],
      contextualTopics: [],
    });

    const exactScore = computeContextualRelevanceScore(exactMatch, "education", ["tnpsc", "upsc"]);
    const partialScore = computeContextualRelevanceScore(partialMatch, "education", ["tnpsc", "upsc"]);
    const fallbackScore = computeContextualRelevanceScore(untargeted, "education", ["tnpsc", "upsc"]);

    expect(exactScore).toBe(1);
    expect(partialScore).toBeGreaterThan(fallbackScore);
    expect(fallbackScore).toBe(0.25);
  });

  it("separates fixed_placement, CPC, and CPM cohorts without comparing raw CPC vs CPM bids", () => {
    const selector = new RulesBasedAdSelector();
    const adUnitId = "unit-hybrid-1";

    const lowCpc = makeCandidate({
      campaignId: "camp-cpc-low",
      pricingModel: "cpc",
      unitPriceMinor: 200,
      contextualTopics: ["tnpsc"],
    });
    const highCpc = makeCandidate({
      campaignId: "camp-cpc-high",
      pricingModel: "cpc",
      unitPriceMinor: 1000,
      contextualTopics: ["tnpsc"],
    });
    const cpm = makeCandidate({
      campaignId: "camp-cpm",
      pricingModel: "cpm",
      unitPriceMinor: 50_000, // Higher raw number than CPC, but incompatible unit
      contextualTopics: ["tnpsc"],
    });
    const fixed = makeCandidate({
      campaignId: "camp-fixed",
      pricingModel: "fixed_placement",
      fixedPlacementRef: adUnitId,
      unitPriceMinor: 50_000,
    });

    // Fixed placement takes priority
    const first = selector.select([lowCpc, highCpc, cpm, fixed], {
      adUnitId,
      placementType: "native_card",
      contextCategory: "education",
      contextTopics: ["tnpsc"],
    });
    expect(first?.campaignId).toBe("camp-fixed");

    // When CPC has fewer cohort deliveries than CPM, CPC wins and highCpc beats lowCpc via normalized bid
    const cpcWin = selector.select([lowCpc, highCpc, cpm], {
      adUnitId,
      placementType: "native_card",
      contextCategory: "education",
      contextTopics: ["tnpsc"],
      cohortDeliveriesToday: { cpc: 2, cpm: 5 },
    });
    expect(cpcWin?.campaignId).toBe("camp-cpc-high");

    // When CPM has fewer cohort deliveries than CPC, CPM wins (raw bid never compared across cohorts)
    const cpmWin = selector.select([lowCpc, highCpc, cpm], {
      adUnitId,
      placementType: "native_card",
      contextCategory: "education",
      contextTopics: ["tnpsc"],
      cohortDeliveriesToday: { cpc: 5, cpm: 2 },
    });
    expect(cpmWin?.campaignId).toBe("camp-cpm");
  });

  it("enforces excludedTopics override, untargeted fallback, cohort rotation, daily caps, and prohibited IWin zones in DB", async () => {
    const ctx = { requestId: "req-stage4-1" };
    const staff = await registerUser(
      db,
      { email: "s4-admin@example.com", password: "StrongPassword!123", fullName: "S4 Admin" },
      ctx,
    );
    await db.insert(staffRoleAssignments).values([
      { userId: staff.user.id, roleKey: "advertiser_reviewer" },
      { userId: staff.user.id, roleKey: "publisher_reviewer" },
      { userId: staff.user.id, roleKey: "moderator" },
    ]);

    const pubUser = await registerUser(
      db,
      { email: "s4-pub@example.com", password: "StrongPassword!123", fullName: "S4 Pub" },
      ctx,
    );
    const pubOrg = await createOrganization(
      db,
      pubUser.user.id,
      {
        legalName: "IWin S4 Pvt Ltd",
        displayName: "IWin S4",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["publisher"],
      },
      ctx,
    );
    const pubProf = await upsertPublisherProfile(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        entityType: "business",
        legalName: "IWin S4 Pvt Ltd",
        displayName: "IWin S4",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://iwin-s4.example.com",
        publisherCategory: "education",
        contactName: "S4 Pub",
        contactEmail: "s4-pub@example.com",
        contactPhone: "+919876543211",
        addressLine1: "1 Main St",
        city: "Chennai",
        state: "TN",
        postalCode: "600001",
      },
      ctx,
    );
    await submitPublisherProfile(db, pubOrg.organization.id, pubUser.user.id, ctx);
    await reviewPublisherProfile(
      db,
      pubProf.id,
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
        displayName: "IWin Student Portal",
        domainOrPackage: "student-s4.iwin.example.com",
        category: "education",
        audienceContext: "student_portal",
        countryCodes: ["IN"],
        languages: ["en"],
      },
      ctx,
    );
    const chal = await createVerificationChallenge(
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
      { challengeId: chal.id },
      ctx,
      {
        dnsResolver: {
          async resolveTxt() {
            return [[`aarise-ads-verification=${chal.token}`]];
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
        name: "Student Native Card",
        placementType: "native_card",
        supportedFormats: ["native", "product_card"],
        width: 0,
        height: 0,
        isResponsive: true,
        deviceTargets: ["desktop"],
        label: "Sponsored",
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
      { email: "s4-adv@example.com", password: "StrongPassword!123", fullName: "S4 Adv" },
      ctx,
    );
    const advOrg = await createOrganization(
      db,
      advUser.user.id,
      {
        legalName: "S4 Advertiser Pvt Ltd",
        displayName: "S4 Advertiser",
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
        legalName: "S4 Advertiser Pvt Ltd",
        displayName: "S4 Advertiser",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://s4adv.example.com",
        businessCategory: "education",
        contactName: "S4 Adv",
        contactEmail: "s4-adv@example.com",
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

    const startAt = new Date(Date.now() - 60_000).toISOString();
    const endAt = new Date(Date.now() + 86_400_000).toISOString();

    async function createApprovedCampaignWithNative(params: {
      name: string;
      pricingModel: "cpc" | "cpm";
      unitPriceMinor: number;
      topics: string[];
      excluded: string[];
    }) {
      const camp = await createCampaign(
        db,
        advOrg.organization.id,
        advUser.user.id,
        {
          name: params.name,
          objective: "traffic",
          pricingModel: params.pricingModel,
          unitPriceMinor: params.unitPriceMinor,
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
            contextualCategories: ["education"],
            contextualTopics: params.topics,
            excludedTopics: params.excluded,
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
          name: `${params.name} Creative`,
          format: "native",
          headline: params.name,
          body: "Trusted exam preparation resources.",
          ctaText: "Learn More",
          destinationUrl: "https://s4adv.example.com/offer",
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
      return camp;
    }

    // Excluded campaign has positive topic match ("tnpsc") AND excluded topic ("ssc")
    const excludedCamp = await createApprovedCampaignWithNative({
      name: "Excluded Camp",
      pricingModel: "cpc",
      unitPriceMinor: 900,
      topics: ["tnpsc"],
      excluded: ["ssc"],
    });
    // Untargeted fallback campaign (CPC)
    const fallbackCamp = await createApprovedCampaignWithNative({
      name: "Fallback Camp",
      pricingModel: "cpc",
      unitPriceMinor: 300,
      topics: [],
      excluded: [],
    });
    // CPM campaign matching tnpsc
    const cpmCamp = await createApprovedCampaignWithNative({
      name: "CPM TNPSC Camp",
      pricingModel: "cpm",
      unitPriceMinor: 5000,
      topics: ["tnpsc"],
      excluded: [],
    });

    // 1. Prohibited IWin context is always rejected
    const blockedRes = await decideAd(
      db,
      {
        publisherId: pubOrg.organization.id,
        propertyId: prop.id,
        adUnitId: unit.id,
        sdkVersion: "1.1.0",
        supportedFormats: ["native"],
        contextCategory: "education",
        contextTopics: ["tnpsc"],
        language: "en",
        countryCode: "IN",
        deviceClass: "desktop",
        placementContext: "mock_test",
        consentSignals: { contextualOnly: true, personalizationAllowed: false },
        testMode: true,
        requestNonce: crypto.randomUUID(),
        requestTimestamp: new Date().toISOString(),
      },
      { keyRing: KEY_RING, frequencySalt: "s4-salt" },
    );
    expect(blockedRes.decision).toBe("no_fill");
    expect(blockedRes.reasonCategory).toBe("PROHIBITED_CONTEXT");

    // 2. Request with contextTopics: ["tnpsc", "ssc"] -> excludedCamp MUST NOT serve; cpmCamp & fallbackCamp serve across requests
    const servedCampaigns = new Set<string>();
    const concurrentReqs = await Promise.all(
      Array.from({ length: 6 }, () =>
        decideAd(
          db,
          {
            publisherId: pubOrg.organization.id,
            propertyId: prop.id,
            adUnitId: unit.id,
            sdkVersion: "1.1.0",
            supportedFormats: ["native"],
            contextCategory: "education",
            contextTopics: ["tnpsc", "ssc"],
            language: "en",
            countryCode: "IN",
            deviceClass: "desktop",
            placementContext: "student_dashboard",
            consentSignals: { contextualOnly: true, personalizationAllowed: false },
            testMode: true,
            requestNonce: crypto.randomUUID(),
            requestTimestamp: new Date().toISOString(),
          },
          { keyRing: KEY_RING, frequencySalt: "s4-salt", defaultDailyDeliveryCap: 3 },
        ),
      ),
    );

    for (const r of concurrentReqs) {
      expect(r.decision).toBe("filled");
      if (r.decision === "filled" && r.ad?.campaignId) {
        expect(r.ad.campaignId).not.toBe(excludedCamp.id);
        expect(r.ad.advertiserDisplayName).toBe("S4 Advertiser");
        servedCampaigns.add(r.ad.campaignId);
      }
    }

    // Both CPM and CPC fallback served (zero starvation, cap=3 each => 6 total fills)
    expect(servedCampaigns.has(cpmCamp.id)).toBe(true);
    expect(servedCampaigns.has(fallbackCamp.id)).toBe(true);

    // 7th request hits dailyCap=3 on both uncapped campaigns -> clean no_fill
    const cappedRes = await decideAd(
      db,
      {
        publisherId: pubOrg.organization.id,
        propertyId: prop.id,
        adUnitId: unit.id,
        sdkVersion: "1.1.0",
        supportedFormats: ["native"],
        contextCategory: "education",
        contextTopics: ["tnpsc", "ssc"],
        language: "en",
        countryCode: "IN",
        deviceClass: "desktop",
        placementContext: "student_dashboard",
        consentSignals: { contextualOnly: true, personalizationAllowed: false },
        testMode: true,
        requestNonce: crypto.randomUUID(),
        requestTimestamp: new Date().toISOString(),
      },
      { keyRing: KEY_RING, frequencySalt: "s4-salt", defaultDailyDeliveryCap: 3 },
    );
    expect(cappedRes.decision).toBe("no_fill");
  });
});
