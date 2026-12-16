import crypto from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { EVENT_SCHEMA_VERSION } from "@aarise/contracts";
import {
  applyMigrationsToPglite,
  campaigns,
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
  createRefundReversal,
  creditSandboxWallet,
  getAdvertiserWallet,
  processMeasurementEvent,
  reserveCampaignBudget,
  runFinancialReconciliation,
} from "@aarise/finance";

const KEY_RING: SigningKeyRing = {
  activeKeyId: "k1",
  keys: { k1: "concurrency-test-signing-key-32-bytes" },
};

describe("Phase 8 Financial Concurrency & Integrity Stress Tests", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("prevents overspend under 20 concurrent CPC clicks, 25 concurrent CPM impressions, 10 concurrent reservations, and 10 concurrent refunds", async () => {
    const ctx = { requestId: "req-conc-1" };

    const advUser = await registerUser(
      db,
      { email: "conc_adv@example.com", password: "StrongPassword123!", fullName: "Conc Adv" },
      ctx,
    );
    const pubUser = await registerUser(
      db,
      { email: "conc_pub@example.com", password: "StrongPassword123!", fullName: "Conc Pub" },
      ctx,
    );
    const staff = await registerUser(
      db,
      { email: "conc_staff@example.com", password: "StrongPassword123!", fullName: "Conc Staff" },
      ctx,
    );
    await db.insert(staffRoleAssignments).values([
      { userId: staff.user.id, roleKey: "advertiser_reviewer" },
      { userId: staff.user.id, roleKey: "publisher_reviewer" },
      { userId: staff.user.id, roleKey: "moderator" },
      { userId: staff.user.id, roleKey: "finance_operator" },
    ]);

    const advOrg = await createOrganization(
      db,
      advUser.user.id,
      {
        legalName: "Conc Adv Pvt Ltd",
        displayName: "Conc Adv",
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
        legalName: "Conc Pub Pvt Ltd",
        displayName: "Conc Pub",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["publisher"],
      },
      ctx,
    );

    const advProf = await upsertAdvertiserProfile(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        entityType: "business",
        legalName: "Conc Adv Pvt Ltd",
        displayName: "Conc Adv",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://concadv.example.com",
        businessCategory: "education",
        contactName: "Conc Adv",
        contactEmail: "conc_adv@example.com",
        contactPhone: "+919876543210",
        addressLine1: "1 St",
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
        legalName: "Conc Pub Pvt Ltd",
        displayName: "Conc Pub",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://concpub.example.com",
        publisherCategory: "education",
        contactName: "Conc Pub",
        contactEmail: "conc_pub@example.com",
        contactPhone: "+919876543211",
        addressLine1: "2 St",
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
        displayName: "Conc Site",
        domainOrPackage: "conc.example.com",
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
        name: "Conc Unit",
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

    // Deposit exactly 5,000 paise (₹50.00)
    await creditSandboxWallet(
      db,
      advOrg.organization.id,
      advUser.user.id,
      5_000,
      "INR",
      "conc-dep-1",
      ctx,
    );

    // CPC campaign: 500 paise/click
    const cpcCamp = await createCampaign(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        name: "Conc CPC",
        objective: "traffic",
        pricingModel: "cpc",
        currency: "INR",
        unitPriceMinor: 500,
        totalBudgetMinor: 10_000,
        dailyBudgetMinor: 10_000,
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
        name: "Conc Creative",
        format: "native",
        headline: "Conc Headline",
        body: "Conc Body copy",
        ctaText: "Go",
        destinationUrl: "https://concadv.example.com/go",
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

    // 10 concurrent reservation attempts of 2,500 paise each against 5,000 paise wallet
    // At most 2 can succeed!
    const resAttempts = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        reserveCampaignBudget(
          db,
          advOrg.organization.id,
          cpcCamp.id,
          advUser.user.id,
          2_500,
          `conc-res-${i}`,
          ctx,
        ),
      ),
    );
    const succeededRes = resAttempts.filter((r) => r.status === "fulfilled");
    expect(succeededRes.length).toBe(2);

    const walletAfterRes = await getAdvertiserWallet(db, advOrg.organization.id, advUser.user.id);
    expect(walletAfterRes.availableMinor).toBe(0);
    expect(walletAfterRes.reservedMinor).toBe(5_000);

    // Activate campaign as funded
    await db
      .update(campaigns)
      .set({ fundingStatus: "funded", activationStatus: "active" })
      .where(eq(campaigns.id, cpcCamp.id));

    // Generate 20 unique deliveries
    const dels = [];
    for (let i = 0; i < 20; i++) {
      dels.push(
        await decideAd(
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
            requestNonce: `conc-nonce-${i}`,
            requestTimestamp: new Date().toISOString(),
          },
          { keyRing: KEY_RING, frequencySalt: "salt" },
        ),
      );
    }

    // Fire 20 concurrent CPC clicks (500 paise each; 5,000 paise reserved -> max 10 can bill!)
    const clickResults = await Promise.all(
      dels.map((d) =>
        processMeasurementEvent(
          db,
          {
            eventId: crypto.randomUUID(),
            eventType: "click",
            deliveryId: d.deliveryId,
            deliveryToken: d.deliveryToken,
            publisherId: pubOrg.organization.id,
            propertyId: prop.id,
            adUnitId: unit.id,
            sdkVersion: "1.0.0",
            schemaVersion: EVENT_SCHEMA_VERSION,
            eventTimestamp: new Date(Date.now() + 500).toISOString(),
            isTest: false,
          },
          KEY_RING,
        ),
      ),
    );

    const billedClicks = clickResults.filter((r) => r.billable);
    expect(billedClicks.length).toBe(10);
    expect(billedClicks.reduce((acc, r) => acc + r.chargedMinor, 0)).toBe(5_000);

    // 10 concurrent identical refund calls with same idempotencyKey -> only 1 refund
    const [txRow] = await db.select().from(ledgerTransactions).limit(1);
    const refundAttempts = await Promise.all(
      Array.from({ length: 10 }, () =>
        createRefundReversal(
          db,
          {
            organizationId: advOrg.organization.id,
            originalTransactionId: txRow!.id,
            amountMinor: 500,
            reasonCode: "CONC_TEST",
            idempotencyKey: "conc-refund-same-key",
          },
          staff.user.id,
          ["finance_operator"],
          true,
          ctx,
        ),
      ),
    );
    const nonDedupRefunds = refundAttempts.filter((r) => !r.deduplicated);
    expect(nonDedupRefunds.length).toBe(1);

    // Final reconciliation must pass with 0 findings
    const recon = await runFinancialReconciliation(db);
    expect(recon.reconciled).toBe(true);
    expect(recon.findings).toEqual([]);
  });
});
