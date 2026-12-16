import crypto from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { DeliveryRequestSchema } from "@aarise/contracts";
import {
  applyMigrationsToPglite,
  campaigns,
  createTestPgliteClient,
  houseAds,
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
  suspendPublisherProperty,
  updatePropertyRestrictions,
  upsertPublisherProfile,
  verifyPropertyOwnership,
} from "@aarise/publisher";
import {
  decideAd,
  signDeliveryToken,
  verifyDeliveryToken,
  type SigningKeyRing,
} from "@aarise/delivery";

const KEY_RING: SigningKeyRing = {
  activeKeyId: "k2",
  keys: {
    k1: "old-key-material-at-least-32-bytes-long",
    k2: "new-key-material-at-least-32-bytes-long",
  },
};

describe("Phase 4 Ad Delivery Engine, Tokens, Pacing & Privacy", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("signs, rotates, validates, and detects tampering/expiry on delivery tokens", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const token = signDeliveryToken(
      {
        deliveryId: "del-1",
        publisherId: "pub-1",
        propertyId: "prop-1",
        adUnitId: "unit-1",
        campaignId: "camp-1",
        creativeId: "cr-1",
        isTest: true,
        isHouseAd: false,
        requestNonce: "nonce-123456",
        iat: nowSec,
        exp: nowSec + 300,
      },
      KEY_RING,
    );

    const verified = verifyDeliveryToken(
      token,
      KEY_RING,
      { publisherId: "pub-1", propertyId: "prop-1", adUnitId: "unit-1" },
      nowSec,
    );
    expect(verified.deliveryId).toBe("del-1");

    // Tampered payload
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1]}x.${parts[2]}`;
    expect(() => verifyDeliveryToken(tampered, KEY_RING, undefined, nowSec)).toThrow(
      /signature/,
    );

    // Context mismatch
    expect(() =>
      verifyDeliveryToken(token, KEY_RING, { publisherId: "pub-other" }, nowSec),
    ).toThrow(/publisherId mismatch/);

    // Expired
    expect(() => verifyDeliveryToken(token, KEY_RING, undefined, nowSec + 301)).toThrow(
      /expired/,
    );
  });

  it("rejects arbitrary or academic targeting fields in DeliveryRequestSchema", () => {
    expect(() =>
      DeliveryRequestSchema.parse({
        publisherId: crypto.randomUUID(),
        propertyId: crypto.randomUUID(),
        adUnitId: crypto.randomUUID(),
        sdkVersion: "1.0.0",
        supportedFormats: ["native"],
        requestNonce: "nonce-12345678",
        requestTimestamp: new Date().toISOString(),
        studentMarks: 95,
      }),
    ).toThrow();
  });

  it("runs the 12-step eligibility pipeline, concurrency pacing, frequency caps, no-fill, and house-ad fallback", async () => {
    const ctx = { requestId: "req-p4-1" };

    // Setup users & staff reviewer
    const advUser = await registerUser(
      db,
      { email: "p4adv@example.com", password: "StrongPassword123!", fullName: "P4 Adv" },
      ctx,
    );
    const pubUser = await registerUser(
      db,
      { email: "p4pub@example.com", password: "StrongPassword123!", fullName: "P4 Pub" },
      ctx,
    );
    const staff = await registerUser(
      db,
      { email: "p4staff@example.com", password: "StrongPassword123!", fullName: "P4 Staff" },
      ctx,
    );
    await db.insert(staffRoleAssignments).values([
      { userId: staff.user.id, roleKey: "advertiser_reviewer" },
      { userId: staff.user.id, roleKey: "publisher_reviewer" },
      { userId: staff.user.id, roleKey: "moderator" },
    ]);

    // Orgs
    const advOrg = await createOrganization(
      db,
      advUser.user.id,
      {
        legalName: "P4 Advertiser Pvt Ltd",
        displayName: "P4 Advertiser",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["advertiser"],
      },
      ctx,
    );
    const pubOrg = await createOrganization(
      db,
      pubUser.user.id,
      {
        legalName: "IWin P4 Publisher Pvt Ltd",
        displayName: "IWin P4",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["publisher"],
      },
      ctx,
    );

    // Approve Advertiser Profile
    const advProf = await upsertAdvertiserProfile(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        entityType: "business",
        legalName: "P4 Advertiser Pvt Ltd",
        displayName: "P4 Advertiser",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://p4adv.example.com",
        businessCategory: "education",
        contactName: "P4 Adv",
        contactEmail: "p4adv@example.com",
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
      advProf.id,
      staff.user.id,
      ["advertiser_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    // Approve Publisher Profile, Property & Ad Unit
    const pubProf = await upsertPublisherProfile(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        entityType: "business",
        legalName: "IWin P4 Publisher Pvt Ltd",
        displayName: "IWin P4",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://iwinp4.example.com",
        publisherCategory: "education",
        contactName: "P4 Pub",
        contactEmail: "p4pub@example.com",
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
        domainOrPackage: "student.iwinp4.example.com",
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
        name: "Student Card",
        placementType: "native_card",
        supportedFormats: ["native"],
        width: 0,
        height: 0,
        isResponsive: true,
        deviceTargets: ["desktop", "mobile"],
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

    // Create & approve Campaign + Creative
    const camp = await createCampaign(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        name: "P4 Active Campaign",
        objective: "traffic",
        pricingModel: "cpc",
        currency: "INR",
        unitPriceMinor: 500,
        totalBudgetMinor: 100_000,
        dailyBudgetMinor: 20_000,
        startAt: new Date(Date.now() - 60_000).toISOString(),
        endAt: new Date(Date.now() + 86400_000).toISOString(),
        timezone: "Asia/Kolkata",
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
        name: "P4 Native",
        format: "native",
        headline: "Crack JEE with Guided Practice",
        body: "Structured mock tests and analytics.",
        ctaText: "Start Now",
        destinationUrl: "https://p4adv.example.com/jee",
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

    const baseReq = {
      publisherId: pubOrg.organization.id,
      propertyId: prop.id,
      adUnitId: unit.id,
      sdkVersion: "1.0.0",
      supportedFormats: ["native" as const],
      contextCategory: "education" as const,
      language: "en",
      countryCode: "IN",
      deviceClass: "desktop" as const,
      placementContext: "student_dashboard" as const,
      consentSignals: { contextualOnly: true, personalizationAllowed: false },
      testMode: true,
      requestTimestamp: new Date().toISOString(),
    };

    const engineOpts = {
      keyRing: KEY_RING,
      frequencySalt: "test-freq-salt",
      defaultDailyDeliveryCap: 3,
      defaultFrequencyCapDaily: 2,
    };

    // 1. Unfunded campaign MUST return no_fill
    const unfundedRes = await decideAd(
      db,
      { ...baseReq, requestNonce: "nonce-unfunded-1" },
      engineOpts,
    );
    expect(unfundedRes.decision).toBe("no_fill");

    // 2. Prohibited IWin placement context (mock_test) MUST return no_fill
    const mockTestRes = await decideAd(
      db,
      { ...baseReq, placementContext: "mock_test", requestNonce: "nonce-mock-test-1" },
      engineOpts,
    );
    expect(mockTestRes.decision).toBe("no_fill");
    expect(mockTestRes.reasonCategory).toBe("PROHIBITED_CONTEXT");

    // Mark campaign as sandbox_funded for delivery testing
    await db
      .update(campaigns)
      .set({ fundingStatus: "sandbox_funded", activationStatus: "active" })
      .where(eq(campaigns.id, camp.id));

    // 3. Eligible test-mode request -> FILLED with signed token
    const filled1 = await decideAd(
      db,
      { ...baseReq, frequencyKey: "anon-browser-1", requestNonce: "nonce-fill-1" },
      engineOpts,
    );
    expect(filled1.decision).toBe("filled");
    expect(filled1.ad?.headline).toBe("Crack JEE with Guided Practice");
    expect(filled1.ad?.label).toBe("Sponsored");
    expect(filled1.deliveryToken).toBeDefined();

    // 4. Duplicate requestNonce -> DUPLICATE_REQUEST
    const dupRes = await decideAd(
      db,
      { ...baseReq, frequencyKey: "anon-browser-1", requestNonce: "nonce-fill-1" },
      engineOpts,
    );
    expect(dupRes.decision).toBe("no_fill");
    expect(dupRes.reasonCategory).toBe("DUPLICATE_REQUEST");

    // 5. Frequency cap (cap = 2): 2nd fills, 3rd no-fills for anon-browser-1
    const filled2 = await decideAd(
      db,
      { ...baseReq, frequencyKey: "anon-browser-1", requestNonce: "nonce-fill-2" },
      engineOpts,
    );
    expect(filled2.decision).toBe("filled");

    const freqCapped = await decideAd(
      db,
      { ...baseReq, frequencyKey: "anon-browser-1", requestNonce: "nonce-fill-3" },
      engineOpts,
    );
    expect(freqCapped.decision).toBe("no_fill");

    // 6. Concurrency pacing cap (dailyCap = 3; 2 already used -> 1 left under concurrent load)
    const concurrent = await Promise.all([
      decideAd(db, { ...baseReq, requestNonce: "nonce-conc-1" }, engineOpts),
      decideAd(db, { ...baseReq, requestNonce: "nonce-conc-2" }, engineOpts),
      decideAd(db, { ...baseReq, requestNonce: "nonce-conc-3" }, engineOpts),
    ]);
    const filledConcurrent = concurrent.filter((r) => r.decision === "filled");
    expect(filledConcurrent.length).toBe(1);

    // 7. House-ad fallback when daily cap is exhausted
    await db.insert(houseAds).values({
      organizationId: pubOrg.organization.id,
      name: "AARISE House Promo",
      format: "native",
      headline: "Advertise on AARISE ONE Ads",
      body: "Reach verified publishers across India.",
      ctaText: "Learn More",
      destinationUrl: "https://ads.aariseone.example.com",
      countryCodes: ["IN"],
      placementTypes: ["native_card"],
      approvalStatus: "approved",
      isActive: true,
    });

    const houseRes = await decideAd(
      db,
      { ...baseReq, requestNonce: "nonce-house-1" },
      engineOpts,
    );
    expect(houseRes.decision).toBe("house_ad");
    expect(houseRes.ad?.isHouseAd).toBe(true);

    // 8. Publisher blocking advertiser overrides everything -> no_fill (or house_ad, never advOrg)
    await updatePropertyRestrictions(
      db,
      pubOrg.organization.id,
      prop.id,
      pubUser.user.id,
      {
        blockedCategories: [],
        blockedAdvertiserOrgIds: [advOrg.organization.id],
        sensitiveCategoriesBlocked: true,
      },
      ctx,
    );

    const blockedRes = await decideAd(
      db,
      { ...baseReq, requestNonce: "nonce-blocked-1" },
      { ...engineOpts, defaultDailyDeliveryCap: 100 },
    );
    expect(blockedRes.ad?.campaignId ?? null).toBeNull();

    // 9. Suspended property -> no_fill (even house ad must not serve!)
    await suspendPublisherProperty(
      db,
      prop.id,
      staff.user.id,
      ["publisher_reviewer"],
      true,
      "Emergency suspension",
      ctx,
    );
    const suspendedRes = await decideAd(
      db,
      { ...baseReq, requestNonce: "nonce-susp-1" },
      engineOpts,
    );
    expect(suspendedRes.decision).toBe("no_fill");
    expect(suspendedRes.reasonCategory).toBe("INVENTORY_INELIGIBLE");
  });
});
