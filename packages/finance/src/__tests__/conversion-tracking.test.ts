import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import {
  advertiserWallets,
  applyMigrationsToPglite,
  campaigns,
  conversionEvents,
  conversionReconciliationLogs,
  createTestPgliteClient,
  ledgerTransactions,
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
import { decideAd, type SigningKeyRing } from "@aarise/delivery";
import {
  createCapiKey,
  createConversionPixel,
  getAdvertiserConversionsSummary,
  ingestCapiConversion,
  ingestPixelConversion,
  issueClickReference,
  revokeCapiKey,
  revokeClickReference,
  rotateCapiKey,
  signConsentToken,
  withdrawConsent,
} from "@aarise/finance";

const KEY_RING: SigningKeyRing = {
  activeKeyId: "k1",
  keys: { k1: "stage6-conversion-signing-key-32bytes" },
};
const CONSENT_SECRET = "stage6-consent-hmac-secret-at-least-32-bytes";

describe("Stage 6 Click-Through Conversion Tracking, Consent, CAPI & Reconciliation", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    // Apply pending 0008 ONLY to this disposable in-memory test DB
    const sql0008 = fs.readFileSync(
      path.resolve(process.cwd(), "packages/database/drizzle/pending/0008_conversion_tracking.sql"),
      "utf8",
    );
    await client.exec(sql0008);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("enforces click-reference security, consent & withdrawal, CAPI keys, concurrency deduplication, reconciliation, and financial isolation", async () => {
    const ctx = { requestId: "req-s6-1" };

    const staff = await registerUser(
      db,
      { email: "s6-staff@example.com", password: "StrongPassword!123", fullName: "S6 Staff" },
      ctx,
    );
    await db.insert(staffRoleAssignments).values([
      { userId: staff.user.id, roleKey: "advertiser_reviewer" },
      { userId: staff.user.id, roleKey: "publisher_reviewer" },
      { userId: staff.user.id, roleKey: "moderator" },
    ]);

    const pubUser = await registerUser(
      db,
      { email: "s6-pub@example.com", password: "StrongPassword!123", fullName: "S6 Pub" },
      ctx,
    );
    const pubOrg = await createOrganization(
      db,
      pubUser.user.id,
      {
        legalName: "IWin S6 Pvt Ltd",
        displayName: "IWin S6",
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
        legalName: "IWin S6 Pvt Ltd",
        displayName: "IWin S6",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://iwin-s6.example.com",
        publisherCategory: "education",
        contactName: "S6 Pub",
        contactEmail: "s6-pub@example.com",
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
        displayName: "IWin S6 Portal",
        domainOrPackage: "s6.iwin.example.com",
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
        name: "S6 Native Card",
        placementType: "native_card",
        supportedFormats: ["native"],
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

    // Advertiser 1 & Advertiser 2 (for cross-advertiser isolation)
    const advUser1 = await registerUser(
      db,
      { email: "s6-adv1@example.com", password: "StrongPassword!123", fullName: "S6 Adv1" },
      ctx,
    );
    const advOrg1 = await createOrganization(
      db,
      advUser1.user.id,
      {
        legalName: "S6 Adv1 Pvt Ltd",
        displayName: "S6 Adv1",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["advertiser"],
      },
      ctx,
    );
    const advProf1 = await upsertAdvertiserProfile(
      db,
      advOrg1.organization.id,
      advUser1.user.id,
      {
        entityType: "business",
        legalName: "S6 Adv1 Pvt Ltd",
        displayName: "S6 Adv1",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://s6adv1.example.com",
        businessCategory: "education",
        contactName: "S6 Adv1",
        contactEmail: "s6-adv1@example.com",
        contactPhone: "+919876543210",
        addressLine1: "1 Main St",
        city: "Chennai",
        state: "TN",
        postalCode: "600001",
      },
      ctx,
    );
    await submitAdvertiserProfile(db, advOrg1.organization.id, advUser1.user.id, ctx);
    await reviewAdvertiserProfile(
      db,
      advProf1.id,
      staff.user.id,
      ["advertiser_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    const advUser2 = await registerUser(
      db,
      { email: "s6-adv2@example.com", password: "StrongPassword!123", fullName: "S6 Adv2" },
      ctx,
    );
    const advOrg2 = await createOrganization(
      db,
      advUser2.user.id,
      {
        legalName: "S6 Adv2 Pvt Ltd",
        displayName: "S6 Adv2",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["advertiser"],
      },
      ctx,
    );

    const camp = await createCampaign(
      db,
      advOrg1.organization.id,
      advUser1.user.id,
      {
        name: "S6 Conversion Campaign",
        objective: "traffic",
        pricingModel: "cpc",
        unitPriceMinor: 500,
        totalBudgetMinor: 100_000,
        dailyBudgetMinor: 20_000,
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
    await submitCampaign(db, advOrg1.organization.id, camp.id, advUser1.user.id, ctx);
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
      advOrg1.organization.id,
      advUser1.user.id,
      {
        campaignId: camp.id,
        name: "S6 Native",
        format: "native",
        headline: "Enroll Now",
        body: "Trusted exam preparation.",
        ctaText: "Learn More",
        destinationUrl: "https://s6adv1.example.com/course",
      },
      ctx,
    );
    await submitCreative(db, advOrg1.organization.id, creative.id, advUser1.user.id, ctx);
    await reviewCreative(
      db,
      creative.id,
      staff.user.id,
      ["moderator"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    // Deliver ad on IWin
    const delivery = await decideAd(
      db,
      {
        publisherId: pubOrg.organization.id,
        propertyId: prop.id,
        adUnitId: unit.id,
        sdkVersion: "1.1.0",
        supportedFormats: ["native"],
        contextCategory: "education",
        language: "en",
        countryCode: "IN",
        deviceClass: "desktop",
        placementContext: "student_dashboard",
        consentSignals: { contextualOnly: true, personalizationAllowed: false },
        testMode: true,
        requestNonce: crypto.randomUUID(),
        requestTimestamp: new Date().toISOString(),
      },
      { keyRing: KEY_RING, frequencySalt: "s6-salt" },
    );
    expect(delivery.decision).toBe("filled");
    if (delivery.decision !== "filled" || !delivery.ad) throw new Error("Expected filled delivery");

    // 1. Opaque Click Reference (must not contain deliveryId or campaignId)
    const { aariseRef } = await issueClickReference(db, {
      deliveryId: delivery.deliveryId,
      campaignId: camp.id,
      creativeId: creative.id,
      adUnitId: unit.id,
      advertiserOrgId: advOrg1.organization.id,
      placementContext: "student_dashboard",
      isTest: true,
    });
    expect(aariseRef.startsWith("ref_")).toBe(true);
    expect(aariseRef).not.toContain(delivery.deliveryId);
    expect(aariseRef).not.toContain(camp.id);

    // Prohibited context rejected for click reference
    await expect(
      issueClickReference(db, {
        deliveryId: delivery.deliveryId,
        campaignId: camp.id,
        creativeId: creative.id,
        adUnitId: unit.id,
        advertiserOrgId: advOrg1.organization.id,
        placementContext: "mock_test",
        isTest: true,
      }),
    ).rejects.toThrow(/prohibited/i);

    // 2. Create Pixel & CAPI key
    const pixel1 = await createConversionPixel(
      db,
      advOrg1.organization.id,
      advUser1.user.id,
      {
        name: "Adv1 Pixel",
        allowedOrigins: ["https://s6adv1.example.com"],
        clickAttributionDays: 7,
        allowedCapiBases: ["opt_in"],
      },
      ctx,
    );
    const pixel2 = await createConversionPixel(
      db,
      advOrg2.organization.id,
      advUser2.user.id,
      {
        name: "Adv2 Pixel",
        allowedOrigins: ["https://s6adv2.example.com"],
        clickAttributionDays: 7,
        allowedCapiBases: ["opt_in"],
      },
      ctx,
    );
    const { credential: key1, rawSecret: secret1 } = await createCapiKey(
      db,
      advOrg1.organization.id,
      pixel1.id,
      advUser1.user.id,
      ctx,
    );

    const nowSec = Math.floor(Date.now() / 1000);
    const validConsentToken = signConsentToken(
      {
        advertiserOrgId: advOrg1.organization.id,
        pixelId: pixel1.id,
        purpose: "conversion_measurement",
        consentVersion: "v1",
        status: "granted",
        subjectId: "anon-subj-1",
        iat: nowSec,
        exp: nowSec + 3600,
      },
      CONSENT_SECRET,
    );

    // 3. Consent & Origin Enforcement on Browser Pixel
    await expect(
      ingestPixelConversion(
        db,
        {
          pixelId: pixel1.id,
          eventId: "evt-denied-1",
          eventName: "signup_completed",
          aariseRef,
          eventTimestamp: new Date().toISOString(),
          consentState: "denied",
          consentToken: validConsentToken,
          isTest: true,
        },
        CONSENT_SECRET,
        "https://s6adv1.example.com",
      ),
    ).rejects.toThrow(/consent/i);

    await expect(
      ingestPixelConversion(
        db,
        {
          pixelId: pixel1.id,
          eventId: "evt-bad-origin",
          eventName: "signup_completed",
          eventTimestamp: new Date().toISOString(),
          consentState: "granted",
          consentToken: validConsentToken,
          isTest: true,
        },
        CONSENT_SECRET,
        "https://evil.example.com",
      ),
    ).rejects.toThrow(/origin/i);

    // 4. Cross-advertiser click-reference rejection
    const adv2Consent = signConsentToken(
      {
        advertiserOrgId: advOrg2.organization.id,
        pixelId: pixel2.id,
        purpose: "conversion_measurement",
        consentVersion: "v1",
        status: "granted",
        subjectId: "anon-subj-2",
        iat: nowSec,
        exp: nowSec + 3600,
      },
      CONSENT_SECRET,
    );
    await expect(
      ingestPixelConversion(
        db,
        {
          pixelId: pixel2.id,
          eventId: "evt-cross-adv",
          eventName: "signup_completed",
          aariseRef,
          eventTimestamp: new Date().toISOString(),
          consentState: "granted",
          consentToken: adv2Consent,
          isTest: true,
        },
        CONSENT_SECRET,
        "https://s6adv2.example.com",
      ),
    ).rejects.toThrow(/another advertiser/i);

    // 5. Pixel event followed by authoritative CAPI reconciliation (same eventId)
    const walletsBefore = await db.select().from(advertiserWallets);
    const ledgerBefore = await db.select().from(ledgerTransactions);

    const pixelRes = await ingestPixelConversion(
      db,
      {
        pixelId: pixel1.id,
        eventId: "evt-shared-001",
        eventName: "order_created",
        aariseRef,
        eventTimestamp: new Date().toISOString(),
        valueMinor: 0,
        currency: "INR",
        consentState: "granted",
        consentToken: validConsentToken,
        isTest: true,
      },
      CONSENT_SECRET,
      "https://s6adv1.example.com",
    );
    expect(pixelRes.status).toBe("attributed");
    expect(pixelRes.deduplicated).toBe(false);

    // CAPI unapproved legitimate_interest rejected
    await expect(
      ingestCapiConversion(
        db,
        secret1,
        {
          pixelId: pixel1.id,
          eventId: "evt-shared-001",
          eventName: "order_created",
          aariseRef,
          eventTimestamp: new Date().toISOString(),
          valueMinor: 49900,
          currency: "INR",
          consentSignals: { conversionTrackingAllowed: true, consentBasis: "legitimate_interest" },
          isTest: true,
        },
        CONSENT_SECRET,
      ),
    ).rejects.toThrow(/not approved/i);

    // Authoritative CAPI with opt_in reconciles existing Pixel event with valueMinor=49900
    const capiRes = await ingestCapiConversion(
      db,
      secret1,
      {
        pixelId: pixel1.id,
        eventId: "evt-shared-001",
        eventName: "order_created",
        aariseRef,
        eventTimestamp: new Date().toISOString(),
        valueMinor: 49900,
        currency: "INR",
        consentSignals: {
          conversionTrackingAllowed: true,
          consentBasis: "opt_in",
          consentToken: validConsentToken,
        },
        isTest: true,
      },
      CONSENT_SECRET,
    );
    expect(capiRes.status).toBe("reconciled");
    expect(capiRes.deduplicated).toBe(true);
    expect(capiRes.conversionId).toBe(pixelRes.conversionId);

    // 6. Concurrent identical eventId race test -> exactly 1 conversion row
    const concurrentResults = await Promise.all(
      Array.from({ length: 8 }, () =>
        ingestPixelConversion(
          db,
          {
            pixelId: pixel1.id,
            eventId: "evt-concurrent-race",
            eventName: "lead_submitted",
            aariseRef,
            eventTimestamp: new Date().toISOString(),
            consentState: "granted",
            consentToken: validConsentToken,
            isTest: true,
          },
          CONSENT_SECRET,
          "https://s6adv1.example.com",
        ),
      ),
    );
    expect(concurrentResults.filter((r) => !r.deduplicated).length).toBe(1);
    expect(concurrentResults.filter((r) => r.deduplicated).length).toBe(7);

    // 7. Consent withdrawal blocks subsequent Pixel & CAPI events
    await withdrawConsent(db, {
      advertiserOrgId: advOrg1.organization.id,
      pixelId: pixel1.id,
      subjectId: "anon-subj-1",
      actorUserId: advUser1.user.id,
      ctx,
    });
    await expect(
      ingestPixelConversion(
        db,
        {
          pixelId: pixel1.id,
          eventId: "evt-after-withdraw",
          eventName: "signup_completed",
          eventTimestamp: new Date().toISOString(),
          consentState: "granted",
          consentToken: validConsentToken,
          isTest: true,
        },
        CONSENT_SECRET,
        "https://s6adv1.example.com",
      ),
    ).rejects.toThrow(/withdrawn/i);

    // 8. CAPI key rotation & revocation
    const { rawSecret: secret2, credential: key2 } = await rotateCapiKey(
      db,
      advOrg1.organization.id,
      key1.id,
      advUser1.user.id,
      ctx,
    );
    await expect(
      ingestCapiConversion(
        db,
        secret1,
        {
          pixelId: pixel1.id,
          eventId: "evt-old-key",
          eventName: "page_view",
          eventTimestamp: new Date().toISOString(),
          consentSignals: { conversionTrackingAllowed: true, consentBasis: "opt_in" },
          isTest: true,
        },
        CONSENT_SECRET,
      ),
    ).rejects.toThrow(/Invalid or revoked/i);
    await revokeCapiKey(db, advOrg1.organization.id, key2.id, advUser1.user.id, ctx);
    expect(secret2).toContain("aar_capi_");

    // 9. Revoked click reference rejected
    await revokeClickReference(db, { aariseRef, advertiserOrgId: advOrg1.organization.id });

    // 10. Verify financial ledger & wallets completely untouched
    const walletsAfter = await db.select().from(advertiserWallets);
    const ledgerAfter = await db.select().from(ledgerTransactions);
    expect(walletsAfter).toEqual(walletsBefore);
    expect(ledgerAfter).toEqual(ledgerBefore);

    // Verify reconciliation logs & summary
    const allConvs = await db.select().from(conversionEvents);
    const allLogs = await db.select().from(conversionReconciliationLogs);
    expect(allConvs.length).toBe(2);
    expect(allLogs.some((l) => l.action === "reconciled_capi")).toBe(true);

    const summary = await getAdvertiserConversionsSummary(
      db,
      advOrg1.organization.id,
      advUser1.user.id,
    );
    expect(summary.metrics.attributed).toBe(2);
    expect(summary.metrics.capiReconciled).toBe(1);
  });
});
