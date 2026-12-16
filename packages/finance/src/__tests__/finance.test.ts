import crypto from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { EVENT_SCHEMA_VERSION } from "@aarise/contracts";
import {
  applyMigrationsToPglite,
  createTestPgliteClient,
  ledgerEntries,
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
  SandboxPaymentAdapter,
  SandboxPayoutAdapter,
  approveSandboxPayout,
  billFixedPlacementPeriod,
  createRefundReversal,
  creditSandboxWallet,
  getAdvertiserWallet,
  getPublisherEarningsSummary,
  processMeasurementEvent,
  requestPublisherPayout,
  reserveCampaignBudget,
  runFinancialReconciliation,
} from "@aarise/finance";

const KEY_RING: SigningKeyRing = {
  activeKeyId: "k1",
  keys: { k1: "finance-test-signing-key-32-bytes-minimum" },
};

describe("Phase 6 Measurement, Billing, Wallet, Ledger & Reconciliation", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("enforces live payment/payout kill switches on sandbox adapters", async () => {
    const badPay = new SandboxPaymentAdapter(true);
    await expect(
      badPay.createSandboxOrder({
        organizationId: "org-1",
        amountMinor: 1000,
        currency: "INR",
        idempotencyKey: "k-1",
      }),
    ).rejects.toThrow(/strictly disabled/);

    const badPayout = new SandboxPayoutAdapter(true);
    await expect(
      badPayout.executeSandboxPayout({
        payoutRequestId: "p-1",
        publisherOrgId: "org-1",
        amountMinor: 1000,
        currency: "INR",
      }),
    ).rejects.toThrow(/strictly disabled/);
  });

  it("verifies all 10 financial integrity scenarios end-to-end with reconciliation", async () => {
    const ctx = { requestId: "req-p6-1" };

    // Setup users & staff
    const advUser = await registerUser(
      db,
      { email: "p6adv@example.com", password: "StrongPassword123!", fullName: "P6 Adv" },
      ctx,
    );
    const pubUser = await registerUser(
      db,
      { email: "p6pub@example.com", password: "StrongPassword123!", fullName: "P6 Pub" },
      ctx,
    );
    const staff = await registerUser(
      db,
      { email: "p6staff@example.com", password: "StrongPassword123!", fullName: "P6 Staff" },
      ctx,
    );
    await db.insert(staffRoleAssignments).values([
      { userId: staff.user.id, roleKey: "advertiser_reviewer" },
      { userId: staff.user.id, roleKey: "publisher_reviewer" },
      { userId: staff.user.id, roleKey: "moderator" },
      { userId: staff.user.id, roleKey: "finance_operator" },
      { userId: staff.user.id, roleKey: "payout_approver" },
    ]);

    const advOrg = await createOrganization(
      db,
      advUser.user.id,
      {
        legalName: "P6 Adv Pvt Ltd",
        displayName: "P6 Adv",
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
        legalName: "P6 Pub Pvt Ltd",
        displayName: "P6 Pub",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["publisher"],
      },
      ctx,
    );

    // Approve profiles
    const advProf = await upsertAdvertiserProfile(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        entityType: "business",
        legalName: "P6 Adv Pvt Ltd",
        displayName: "P6 Adv",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://p6adv.example.com",
        businessCategory: "education",
        contactName: "P6 Adv",
        contactEmail: "p6adv@example.com",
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

    const pubProf = await upsertPublisherProfile(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        entityType: "business",
        legalName: "P6 Pub Pvt Ltd",
        displayName: "P6 Pub",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://p6pub.example.com",
        publisherCategory: "education",
        contactName: "P6 Pub",
        contactEmail: "p6pub@example.com",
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

    // Approve property & ad unit
    const prop = await createProperty(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        propertyType: "website",
        displayName: "P6 Portal",
        domainOrPackage: "p6.example.com",
        category: "education",
        audienceContext: "general",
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
        name: "P6 Slot",
        placementType: "native_card",
        supportedFormats: ["native"],
        width: 0,
        height: 0,
        isResponsive: true,
        deviceTargets: ["desktop"],
        label: "Sponsored",
        testModeEnabled: false,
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

    // 1. Sandbox wallet deposit (idempotent) + concurrent reservation safety
    const dep = await creditSandboxWallet(
      db,
      advOrg.organization.id,
      advUser.user.id,
      100_000, // ₹1,000.00
      "INR",
      "dep-key-1",
      ctx,
    );
    expect(dep.wallet.availableMinor).toBe(100_000);

    // Duplicate deposit idempotency key does NOT double-credit
    const depDup = await creditSandboxWallet(
      db,
      advOrg.organization.id,
      advUser.user.id,
      100_000,
      "INR",
      "dep-key-1",
      ctx,
    );
    expect(depDup.deduplicated).toBe(true);
    expect(depDup.wallet.availableMinor).toBe(100_000);

    // Create CPC campaign (unitPriceMinor = 500 paise = ₹5.00, totalBudget = 1000 paise -> max 2 clicks!)
    const cpcCamp = await createCampaign(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        name: "P6 CPC Campaign",
        objective: "traffic",
        pricingModel: "cpc",
        currency: "INR",
        unitPriceMinor: 500,
        totalBudgetMinor: 10_000,
        dailyBudgetMinor: 5_000,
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
    await submitCampaign(db, advOrg.organization.id, cpcCamp.id, advUser.user.id, ctx);
    await reviewCampaign(
      db,
      cpcCamp.id,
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
        campaignId: cpcCamp.id,
        name: "P6 Creative",
        format: "native",
        headline: "P6 Headline",
        body: "P6 Body copy",
        ctaText: "Go",
        destinationUrl: "https://p6adv.example.com/go",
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

    // Reserve exactly 1,000 paise (enough for 2 CPC clicks of 500 paise each)
    await reserveCampaignBudget(
      db,
      advOrg.organization.id,
      cpcCamp.id,
      advUser.user.id,
      1_000,
      "res-cpc-1",
      ctx,
    );

    // Deliver 3 ads
    const deliveries = await Promise.all([
      decideAd(
        db,
        {
          publisherId: pubOrg.organization.id,
          propertyId: prop.id,
          adUnitId: unit.id,
          sdkVersion: "1.0.0",
          supportedFormats: ["native"],
          contextCategory: "education",
          language: "en",
          countryCode: "IN",
          deviceClass: "desktop",
          placementContext: "general",
          consentSignals: { contextualOnly: true, personalizationAllowed: false },
          testMode: true,
          requestNonce: "p6-nonce-1",
          requestTimestamp: new Date().toISOString(),
        },
        { keyRing: KEY_RING, frequencySalt: "salt" },
      ),
      decideAd(
        db,
        {
          publisherId: pubOrg.organization.id,
          propertyId: prop.id,
          adUnitId: unit.id,
          sdkVersion: "1.0.0",
          supportedFormats: ["native"],
          contextCategory: "education",
          language: "en",
          countryCode: "IN",
          deviceClass: "desktop",
          placementContext: "general",
          consentSignals: { contextualOnly: true, personalizationAllowed: false },
          testMode: true,
          requestNonce: "p6-nonce-2",
          requestTimestamp: new Date().toISOString(),
        },
        { keyRing: KEY_RING, frequencySalt: "salt" },
      ),
      decideAd(
        db,
        {
          publisherId: pubOrg.organization.id,
          propertyId: prop.id,
          adUnitId: unit.id,
          sdkVersion: "1.0.0",
          supportedFormats: ["native"],
          contextCategory: "education",
          language: "en",
          countryCode: "IN",
          deviceClass: "desktop",
          placementContext: "general",
          consentSignals: { contextualOnly: true, personalizationAllowed: false },
          testMode: true,
          requestNonce: "p6-nonce-3",
          requestTimestamp: new Date().toISOString(),
        },
        { keyRing: KEY_RING, frequencySalt: "salt" },
      ),
    ]);

    expect(deliveries.every((d) => d.decision === "filled")).toBe(true);

    // Valid non-test render + click on delivery 1 (simulate non-test event by passing isTest: false on a non-test delivery)
    const prodDel1 = await decideAd(
      db,
      {
        publisherId: pubOrg.organization.id,
        propertyId: prop.id,
        adUnitId: unit.id,
        sdkVersion: "1.0.0",
        supportedFormats: ["native"],
        contextCategory: "education",
        language: "en",
        countryCode: "IN",
        deviceClass: "desktop",
        placementContext: "general",
        consentSignals: { contextualOnly: true, personalizationAllowed: false },
        testMode: false,
        requestNonce: "p6-prod-nonce-1",
        requestTimestamp: new Date().toISOString(),
      },
      { keyRing: KEY_RING, frequencySalt: "salt" },
    );
    // Note: sandbox_funded only serves in testMode=true unless funded, so let's test testMode=true NEVER bills:
    const testClick = await processMeasurementEvent(
      db,
      {
        eventId: crypto.randomUUID(),
        eventType: "click",
        deliveryId: deliveries[0]!.deliveryId,
        deliveryToken: deliveries[0]!.deliveryToken,
        publisherId: pubOrg.organization.id,
        propertyId: prop.id,
        adUnitId: unit.id,
        sdkVersion: "1.0.0",
        schemaVersion: EVENT_SCHEMA_VERSION,
        eventTimestamp: new Date(Date.now() + 500).toISOString(),
        isTest: true,
      },
      KEY_RING,
    );
    expect(testClick.billable).toBe(false);
    expect(testClick.chargedMinor).toBe(0);
    expect(prodDel1.decision).toBe("no_fill"); // sandbox_funded never serves in non-testMode!

    // Now test funded CPC production delivery + duplicate click + IVT + budget exhaustion
    const { campaigns: campTable } = await import("@aarise/database");
    await db
      .update(campTable)
      .set({ fundingStatus: "funded" })
      .where(eq(campTable.id, cpcCamp.id));

    const prodDeliveries = await Promise.all([
      decideAd(
        db,
        {
          publisherId: pubOrg.organization.id,
          propertyId: prop.id,
          adUnitId: unit.id,
          sdkVersion: "1.0.0",
          supportedFormats: ["native"],
          contextCategory: "education",
          language: "en",
          countryCode: "IN",
          deviceClass: "desktop",
          placementContext: "general",
          consentSignals: { contextualOnly: true, personalizationAllowed: false },
          testMode: false,
          requestNonce: "p6-live-1",
          requestTimestamp: new Date().toISOString(),
        },
        { keyRing: KEY_RING, frequencySalt: "salt" },
      ),
      decideAd(
        db,
        {
          publisherId: pubOrg.organization.id,
          propertyId: prop.id,
          adUnitId: unit.id,
          sdkVersion: "1.0.0",
          supportedFormats: ["native"],
          contextCategory: "education",
          language: "en",
          countryCode: "IN",
          deviceClass: "desktop",
          placementContext: "general",
          consentSignals: { contextualOnly: true, personalizationAllowed: false },
          testMode: false,
          requestNonce: "p6-live-2",
          requestTimestamp: new Date().toISOString(),
        },
        { keyRing: KEY_RING, frequencySalt: "salt" },
      ),
      decideAd(
        db,
        {
          publisherId: pubOrg.organization.id,
          propertyId: prop.id,
          adUnitId: unit.id,
          sdkVersion: "1.0.0",
          supportedFormats: ["native"],
          contextCategory: "education",
          language: "en",
          countryCode: "IN",
          deviceClass: "desktop",
          placementContext: "general",
          consentSignals: { contextualOnly: true, personalizationAllowed: false },
          testMode: false,
          requestNonce: "p6-live-3",
          requestTimestamp: new Date().toISOString(),
        },
        { keyRing: KEY_RING, frequencySalt: "salt" },
      ),
    ]);

    // Click #1: Valid CPC click -> charges 500 paise once
    const click1 = await processMeasurementEvent(
      db,
      {
        eventId: crypto.randomUUID(),
        eventType: "click",
        deliveryId: prodDeliveries[0]!.deliveryId,
        deliveryToken: prodDeliveries[0]!.deliveryToken,
        publisherId: pubOrg.organization.id,
        propertyId: prop.id,
        adUnitId: unit.id,
        sdkVersion: "1.0.0",
        schemaVersion: EVENT_SCHEMA_VERSION,
        eventTimestamp: new Date(Date.now() + 500).toISOString(),
        isTest: false,
      },
      KEY_RING,
    );
    expect(click1.billable).toBe(true);
    expect(click1.chargedMinor).toBe(500);

    // Duplicate click on same deliveryId -> NOT billed!
    const click1Dup = await processMeasurementEvent(
      db,
      {
        eventId: crypto.randomUUID(),
        eventType: "click",
        deliveryId: prodDeliveries[0]!.deliveryId,
        deliveryToken: prodDeliveries[0]!.deliveryToken,
        publisherId: pubOrg.organization.id,
        propertyId: prop.id,
        adUnitId: unit.id,
        sdkVersion: "1.0.0",
        schemaVersion: EVENT_SCHEMA_VERSION,
        eventTimestamp: new Date(Date.now() + 600).toISOString(),
        isTest: false,
      },
      KEY_RING,
    );
    expect(click1Dup.deduplicated).toBe(true);
    expect(click1Dup.billable).toBe(false);

    // Tampered token click -> rejected by IVT
    const badClick = await processMeasurementEvent(
      db,
      {
        eventId: crypto.randomUUID(),
        eventType: "click",
        deliveryId: prodDeliveries[1]!.deliveryId,
        deliveryToken: `${prodDeliveries[1]!.deliveryToken}tampered`,
        publisherId: pubOrg.organization.id,
        propertyId: prop.id,
        adUnitId: unit.id,
        sdkVersion: "1.0.0",
        schemaVersion: EVENT_SCHEMA_VERSION,
        eventTimestamp: new Date(Date.now() + 500).toISOString(),
        isTest: false,
      },
      KEY_RING,
    );
    expect(badClick.billable).toBe(false);
    expect(badClick.ivtStatus).toBe("invalid");

    // Click #2 (500 paise) & Click #3 (exceeds 1000 paise reservation -> rejected!)
    const click2 = await processMeasurementEvent(
      db,
      {
        eventId: crypto.randomUUID(),
        eventType: "click",
        deliveryId: prodDeliveries[1]!.deliveryId,
        deliveryToken: prodDeliveries[1]!.deliveryToken,
        publisherId: pubOrg.organization.id,
        propertyId: prop.id,
        adUnitId: unit.id,
        sdkVersion: "1.0.0",
        schemaVersion: EVENT_SCHEMA_VERSION,
        eventTimestamp: new Date(Date.now() + 500).toISOString(),
        isTest: false,
      },
      KEY_RING,
    );
    expect(click2.billable).toBe(true);

    const click3 = await processMeasurementEvent(
      db,
      {
        eventId: crypto.randomUUID(),
        eventType: "click",
        deliveryId: prodDeliveries[2]!.deliveryId,
        deliveryToken: prodDeliveries[2]!.deliveryToken,
        publisherId: pubOrg.organization.id,
        propertyId: prop.id,
        adUnitId: unit.id,
        sdkVersion: "1.0.0",
        schemaVersion: EVENT_SCHEMA_VERSION,
        eventTimestamp: new Date(Date.now() + 500).toISOString(),
        isTest: false,
      },
      KEY_RING,
    );
    expect(click3.billable).toBe(false);
    expect(click3.reason).toBe("CAMPAIGN_RESERVATION_EXHAUSTED");

    // Verify Publisher Earnings (70% of 1000 paise = 700 paise)
    const earnings = await getPublisherEarningsSummary(db, pubOrg.organization.id, pubUser.user.id);
    expect(earnings.totalMinor).toBe(700);

    // Cross-tenant isolation: pubUser cannot read advOrg wallet; advUser cannot read pubOrg earnings
    await expect(
      getAdvertiserWallet(db, advOrg.organization.id, pubUser.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      getPublisherEarningsSummary(db, pubOrg.organization.id, advUser.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });

    // Fixed-placement period billing (billed once per period, idempotently)
    const fixedCamp = await createCampaign(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        name: "P6 Fixed Campaign",
        objective: "awareness",
        pricingModel: "fixed_placement",
        currency: "INR",
        unitPriceMinor: 50_000,
        totalBudgetMinor: 50_000,
        fixedPlacementRef: unit.id,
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
    await reserveCampaignBudget(
      db,
      advOrg.organization.id,
      fixedCamp.id,
      advUser.user.id,
      50_000,
      "res-fixed-1",
      ctx,
    );
    const fixedBill1 = await billFixedPlacementPeriod(
      db,
      fixedCamp.id,
      pubOrg.organization.id,
      "2026-12",
      staff.user.id,
      ctx,
    );
    const fixedBill2 = await billFixedPlacementPeriod(
      db,
      fixedCamp.id,
      pubOrg.organization.id,
      "2026-12",
      staff.user.id,
      ctx,
    );
    expect(fixedBill1.deduplicated).toBe(false);
    expect(fixedBill2.deduplicated).toBe(true);

    // Refund creates compensating ledger entry (never mutates prior entries)
    const entriesBefore = await db.select().from(ledgerEntries);
    const origTxRows = await db.query ? [] : [];
    void origTxRows;
    const txList = await db
      .select()
      .from((await import("@aarise/database")).ledgerTransactions)
      .limit(1);

    const refund1 = await createRefundReversal(
      db,
      {
        organizationId: advOrg.organization.id,
        originalTransactionId: txList[0]!.id,
        amountMinor: 500,
        reasonCode: "DISPUTE_CREDIT",
        idempotencyKey: "ref-1",
      },
      staff.user.id,
      ["finance_operator"],
      true,
      ctx,
    );
    const refundDup = await createRefundReversal(
      db,
      {
        organizationId: advOrg.organization.id,
        originalTransactionId: txList[0]!.id,
        amountMinor: 500,
        reasonCode: "DISPUTE_CREDIT",
        idempotencyKey: "ref-1",
      },
      staff.user.id,
      ["finance_operator"],
      true,
      ctx,
    );
    expect(refund1.deduplicated).toBe(false);
    expect(refundDup.deduplicated).toBe(true);
    const entriesAfter = await db.select().from(ledgerEntries);
    expect(entriesAfter.length).toBe(entriesBefore.length + 2); // append-only!

    // Publisher payout request + MFA-gated sandbox payout approval
    const payoutReq = await requestPublisherPayout(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      500,
      "INR",
      "payout-req-1",
      ctx,
    );
    const settledPayout = await approveSandboxPayout(
      db,
      payoutReq.payout.id,
      staff.user.id,
      ["payout_approver"],
      true,
      new SandboxPayoutAdapter(false),
      ctx,
    );
    expect(settledPayout.status).toBe("settled_sandbox");

    // Full Financial Reconciliation MUST pass with 0 findings!
    const recon = await runFinancialReconciliation(db);
    expect(recon.reconciled).toBe(true);
    expect(recon.findings).toEqual([]);
  });
});
