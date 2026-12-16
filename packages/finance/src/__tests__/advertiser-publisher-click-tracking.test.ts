// @vitest-environment jsdom
import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  applyMigrationsToPglite,
  createTestPgliteClient,
  seedSandboxBaseline,
  staffRoleAssignments,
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
  uploadCreativeAsset,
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
import { LocalPrivateStorageAdapter, SandboxMalwareScanner } from "@aarise/domain";
import { decideAd } from "@aarise/delivery";
import { AariseAdsClient } from "@aarise/sdk-web";
import {
  creditSandboxWallet,
  processMeasurementEvent,
  reserveCampaignBudget,
  runFinancialReconciliation,
} from "../index";
import { getAdvertiserAnalytics, getPublisherAnalytics } from "../../../admin/src/analytics";

function makeMinimalPng(width: number, height: number): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 2;
  const len = Buffer.alloc(4);
  len.writeUInt32BE(13, 0);
  const type = Buffer.from("IHDR", "ascii");
  const crc = Buffer.alloc(4);
  return Buffer.concat([sig, len, type, ihdrData, crc]);
}

function makeMinimalMp4(): Buffer {
  const payload = Buffer.from("isom\x00\x00\x02\x00isomiso2avc1mp41", "binary");
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + payload.length, 0);
  header.write("ftyp", 4, "ascii");
  return Buffer.concat([header, payload]);
}

describe("Advertiser, Creative Approval (Video + Banner) & Publisher Click Tracking E2E", () => {
  it("creates AARISE Demo Advertiser, approves video & banner ads, delivers via SDK, tracks clicks, and isolates sandbox finance", async () => {
    const { client, db } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(db);

    const ctx = { requestId: crypto.randomUUID(), ipHash: "127.0.0.1", userAgent: "vitest" };
    const keyRing = { activeKeyId: "k1", keys: { k1: "test-signing-secret-32-chars-minimum" } };
    const storage = new LocalPrivateStorageAdapter();
    const scanner = new SandboxMalwareScanner();

    // 1. Super Admin
    const adminReg = await registerUser(
      db,
      { email: "superadmin@aarise.local", password: "AdminPassword123!", fullName: "Super Admin" },
      ctx,
    );
    await db.insert(staffRoleAssignments).values({
      userId: adminReg.user.id,
      roleKey: "super_admin",
    });

    // 2. Create AARISE Demo Advertiser
    const advUser = await registerUser(
      db,
      { email: "demo.advertiser@aarise.local", password: "AdvPassword123!", fullName: "Demo Adv" },
      ctx,
    );
    const advOrgRes = await createOrganization(
      db,
      advUser.user.id,
      {
        legalName: "AARISE Demo Advertiser Pvt Ltd",
        displayName: "AARISE Demo Advertiser",
        entityType: "business",
        capabilities: ["advertiser"],
        countryCode: "IN",
      },
      ctx,
    );
    const advOrgId = advOrgRes.organization.id;
    const advProfile = await upsertAdvertiserProfile(
      db,
      advOrgId,
      advUser.user.id,
      {
        entityType: "business",
        legalName: "AARISE Demo Advertiser Pvt Ltd",
        displayName: "AARISE Demo Advertiser",
        businessCategory: "technology",
        websiteUrl: "https://example.com",
        contactName: "Demo Adv",
        contactEmail: "demo.advertiser@aarise.local",
        contactPhone: "+919876543210",
        addressLine1: "Tech Park",
        city: "Bengaluru",
        state: "KA",
        postalCode: "560001",
        countryCode: "IN",
        currency: "INR",
      },
      ctx,
    );
    await submitAdvertiserProfile(db, advOrgId, advUser.user.id, ctx);

    // 3. Create Video Campaign (CPM) + Video Creative (MP4)
    const videoCamp = await createCampaign(
      db,
      advOrgId,
      advUser.user.id,
      {
        name: "AARISE Video Campaign",
        objective: "awareness",
        pricingModel: "cpm",
        currency: "INR",
        totalBudgetMinor: 100_000,
        dailyBudgetMinor: 20_000,
        unitPriceMinor: 5_000,
        timezone: "Asia/Kolkata",
        targeting: { countries: ["IN"], languages: ["en"], devices: ["desktop", "mobile"], contextualCategories: [] },
        startAt: new Date(Date.now() - 60_000).toISOString(),
        endAt: new Date(Date.now() + 86_400_000).toISOString(),
      },
      ctx,
    );
    const videoAsset = await uploadCreativeAsset(
      db,
      advOrgId,
      advUser.user.id,
      { fileName: "aarise-brand-video.mp4", mimeType: "video/mp4", buffer: makeMinimalMp4() },
      storage,
      scanner,
      ctx,
    );
    const videoCreative = await createCreative(
      db,
      advOrgId,
      advUser.user.id,
      {
        campaignId: videoCamp.id,
        name: "AARISE Brand Video",
        format: "video",
        headline: "AARISE ONE — Future of Learning & Tech",
        body: "Build. Innovate. Achieve with AARISE ONE.",
        ctaText: "Learn More",
        destinationUrl: "http://localhost:3000/demo/destination",
        assetId: videoAsset.id,
      },
      ctx,
      { allowLocalDevDestination: true },
    );

    // 4. Create Banner Campaign (CPC) + Banner Creative (728x90 PNG)
    const bannerCamp = await createCampaign(
      db,
      advOrgId,
      advUser.user.id,
      {
        name: "AARISE Banner Campaign",
        objective: "traffic",
        pricingModel: "cpc",
        currency: "INR",
        totalBudgetMinor: 100_000,
        dailyBudgetMinor: 20_000,
        unitPriceMinor: 1_000,
        timezone: "Asia/Kolkata",
        targeting: { countries: ["IN"], languages: ["en"], devices: ["desktop", "mobile"], contextualCategories: [] },
        startAt: new Date(Date.now() - 60_000).toISOString(),
        endAt: new Date(Date.now() + 86_400_000).toISOString(),
      },
      ctx,
    );
    const bannerAsset = await uploadCreativeAsset(
      db,
      advOrgId,
      advUser.user.id,
      {
        fileName: "aarise-premium-banner.png",
        mimeType: "image/png",
        buffer: makeMinimalPng(728, 90),
      },
      storage,
      scanner,
      ctx,
    );
    const bannerCreative = await createCreative(
      db,
      advOrgId,
      advUser.user.id,
      {
        campaignId: bannerCamp.id,
        name: "AARISE Premium Banner",
        format: "image_banner",
        headline: "Build. Innovate. Achieve.",
        body: "Discover the future with AARISE ONE.",
        ctaText: "Learn More",
        destinationUrl: "http://localhost:3000/demo/destination",
        assetId: bannerAsset.id,
      },
      ctx,
      { allowLocalDevDestination: true },
    );

    await submitCampaign(db, advOrgId, videoCamp.id, advUser.user.id, ctx);
    await submitCreative(db, advOrgId, videoCreative.creative.id, advUser.user.id, ctx);
    await submitCampaign(db, advOrgId, bannerCamp.id, advUser.user.id, ctx);
    await submitCreative(db, advOrgId, bannerCreative.creative.id, advUser.user.id, ctx);

    await reviewAdvertiserProfile(
      db,
      advProfile.id,
      adminReg.user.id,
      ["super_admin"],
      true,
      { decision: "approve", reasonCode: "APPROVED", notes: "Verified" },
      ctx,
    );
    await reviewCampaign(
      db,
      videoCamp.id,
      adminReg.user.id,
      ["super_admin"],
      true,
      { decision: "approve", reasonCode: "APPROVED", notes: "Approved" },
      ctx,
    );
    await reviewCreative(
      db,
      videoCreative.creative.id,
      adminReg.user.id,
      ["super_admin"],
      true,
      { decision: "approve", reasonCode: "APPROVED", notes: "Approved" },
      ctx,
    );
    await reviewCampaign(
      db,
      bannerCamp.id,
      adminReg.user.id,
      ["super_admin"],
      true,
      { decision: "approve", reasonCode: "APPROVED", notes: "Approved" },
      ctx,
    );
    await reviewCreative(
      db,
      bannerCreative.creative.id,
      adminReg.user.id,
      ["super_admin"],
      true,
      { decision: "approve", reasonCode: "APPROVED", notes: "Approved" },
      ctx,
    );

    await creditSandboxWallet(db, advOrgId, advUser.user.id, 300_000, "INR", "dep-demo-1", ctx);
    await reserveCampaignBudget(db, advOrgId, videoCamp.id, advUser.user.id, 100_000, "res-vid-1", ctx);
    await reserveCampaignBudget(db, advOrgId, bannerCamp.id, advUser.user.id, 100_000, "res-ban-1", ctx);

    // 5. Publisher Org + Property + Banner & Video Ad Units
    const pubUser = await registerUser(
      db,
      { email: "demo.pub@aarise.local", password: "PubPassword123!", fullName: "Demo Pub" },
      ctx,
    );
    const pubOrgRes = await createOrganization(
      db,
      pubUser.user.id,
      {
        legalName: "Demo Publisher Pvt Ltd",
        displayName: "Demo Publisher Org",
        entityType: "business",
        capabilities: ["publisher"],
        countryCode: "IN",
      },
      ctx,
    );
    const pubOrgId = pubOrgRes.organization.id;
    const pubProfile = await upsertPublisherProfile(
      db,
      pubOrgId,
      pubUser.user.id,
      {
        entityType: "business",
        legalName: "Demo Publisher Pvt Ltd",
        displayName: "Demo Publisher Org",
        websiteUrl: "http://localhost:3000",
        publisherCategory: "education",
        contactName: "Demo Pub",
        contactEmail: "demo.pub@aarise.local",
        contactPhone: "+919876543211",
        addressLine1: "Media Hub",
        city: "Bengaluru",
        state: "KA",
        postalCode: "560001",
        countryCode: "IN",
        currency: "INR",
      },
      ctx,
    );
    await submitPublisherProfile(db, pubOrgId, pubUser.user.id, ctx);
    await reviewPublisherProfile(
      db,
      pubProfile.id,
      adminReg.user.id,
      ["super_admin"],
      true,
      { decision: "approve", reasonCode: "APPROVED", notes: "Approved" },
      ctx,
    );

    const prop = await createProperty(
      db,
      pubOrgId,
      pubUser.user.id,
      {
        propertyType: "website",
        displayName: "Local Demo Website",
        domainOrPackage: "localhost",
        category: "education",
        languages: ["en"],
        countryCodes: ["IN"],
        audienceContext: "general",
      },
      ctx,
      { allowLocalDevDomain: true },
    );
    const challenge = await createVerificationChallenge(
      db,
      pubOrgId,
      prop.id,
      pubUser.user.id,
      { method: "dns_txt" },
      ctx,
    );
    await verifyPropertyOwnership(
      db,
      pubOrgId,
      prop.id,
      pubUser.user.id,
      { challengeId: challenge.id },
      ctx,
      { allowLocalDevDomain: true },
    );
    await submitPropertyForReview(db, pubOrgId, prop.id, pubUser.user.id, ctx);
    await reviewPublisherProperty(
      db,
      prop.id,
      adminReg.user.id,
      ["super_admin"],
      true,
      { decision: "approve", reasonCode: "APPROVED", notes: "Approved" },
      ctx,
    );

    const bannerUnit = await createAdUnit(
      db,
      pubOrgId,
      pubUser.user.id,
      {
        propertyId: prop.id,
        name: "Demo Banner 728x90",
        placementType: "banner",
        supportedFormats: ["image_banner"],
        width: 728,
        height: 90,
        isResponsive: true,
        deviceTargets: ["desktop", "mobile"],
        label: "Sponsored",
        testModeEnabled: true,
      },
      ctx,
    );
    await submitAdUnit(db, pubOrgId, bannerUnit.id, pubUser.user.id, ctx);
    await reviewAdUnit(
      db,
      bannerUnit.id,
      adminReg.user.id,
      ["super_admin"],
      true,
      { decision: "approve", reasonCode: "APPROVED", notes: "Approved" },
      ctx,
    );

    const videoUnit = await createAdUnit(
      db,
      pubOrgId,
      pubUser.user.id,
      {
        propertyId: prop.id,
        name: "Demo Video Player",
        placementType: "video",
        supportedFormats: ["video"],
        width: 640,
        height: 360,
        isResponsive: true,
        deviceTargets: ["desktop", "mobile"],
        label: "Sponsored",
        testModeEnabled: true,
      },
      ctx,
    );
    await submitAdUnit(db, pubOrgId, videoUnit.id, pubUser.user.id, ctx);
    await reviewAdUnit(
      db,
      videoUnit.id,
      adminReg.user.id,
      ["super_admin"],
      true,
      { decision: "approve", reasonCode: "APPROVED", notes: "Approved" },
      ctx,
    );

    // 6. Deliver & Render via SDK in jsdom + Click Tracking + Duplicate Rejection
    const pendingFetches: Array<Promise<Response>> = [];
    const mockFetch: typeof fetch = (input, init) => {
      const p = (async () => {
        const url = typeof input === "string" ? input : input.toString();
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (url.endsWith("/delivery/requests")) {
          const decision = await decideAd(db, body, { keyRing, frequencySalt: "test-salt" });
          return new Response(JSON.stringify({ data: decision }), { status: 200 });
        }
        if (url.endsWith("/events/batch")) {
          const results = [];
          for (const ev of body.events) {
            results.push(await processMeasurementEvent(db, ev, keyRing));
          }
          return new Response(JSON.stringify({ data: { results } }), { status: 202 });
        }
        return new Response("Not found", { status: 404 });
      })();
      pendingFetches.push(p);
      return p;
    };

    const sdk = new AariseAdsClient({
      apiBaseUrl: "http://localhost:3000",
      publisherId: pubOrgId,
      propertyId: prop.id,
      testMode: true,
      fetchImpl: mockFetch,
    });

    const bannerContainer = document.createElement("div");
    const videoContainer = document.createElement("div");
    document.body.appendChild(bannerContainer);
    document.body.appendChild(videoContainer);

    let bannerDeliveryId = "";
    let videoDeliveryId = "";

    sdk.mountSlot({
      adUnitId: bannerUnit.id,
      container: bannerContainer,
      supportedFormats: ["image_banner"],
      onRendered: (id) => {
        bannerDeliveryId = id;
      },
    });
    sdk.mountSlot({
      adUnitId: videoUnit.id,
      container: videoContainer,
      supportedFormats: ["video"],
      onRendered: (id) => {
        videoDeliveryId = id;
      },
    });

    await Promise.all(pendingFetches);
    await new Promise((r) => setTimeout(r, 50));
    await Promise.all(pendingFetches);

    expect(bannerDeliveryId).not.toBe("");
    expect(videoDeliveryId).not.toBe("");
    expect(bannerContainer.querySelector("img")?.getAttribute("src")).toContain(bannerAsset.id);
    expect(videoContainer.querySelector("video")?.getAttribute("src")).toContain(videoAsset.id);

    const bannerLinks = bannerContainer.querySelectorAll("a");
    const bannerLink = bannerLinks[bannerLinks.length - 1];
    const videoLinks = videoContainer.querySelectorAll("a");
    const videoLink = videoLinks[videoLinks.length - 1];
    expect(bannerLink?.getAttribute("aria-label")).toContain("Learn More");
    expect(videoLink?.textContent).toBe("Learn More");

    bannerLink?.click();
    videoLink?.click();
    await new Promise((r) => setTimeout(r, 50));
    await Promise.all(pendingFetches);

    // Verify duplicate eventId protection on server
    const dupEventId = crypto.randomUUID();
    const dupPayload = {
      eventId: dupEventId,
      eventType: "click" as const,
      deliveryId: bannerDeliveryId,
      publisherId: pubOrgId,
      propertyId: prop.id,
      adUnitId: bannerUnit.id,
      sdkVersion: "1.0.0",
      schemaVersion: "1.0.0" as const,
      eventTimestamp: new Date().toISOString(),
      isTest: true,
    };
    await processMeasurementEvent(db, dupPayload, keyRing);
    const dupRes = await processMeasurementEvent(db, dupPayload, keyRing);
    expect(dupRes.deduplicated).toBe(true);
    expect(dupRes.billable).toBe(false);

    // 7. Verify Publisher & Advertiser Analytics + Tenant Isolation + Zero Financial Impact
    const pubAnalytics = await getPublisherAnalytics(db, pubOrgId, pubUser.user.id);
    expect(pubAnalytics.totals.totalDeliveries).toBeGreaterThanOrEqual(2);
    expect(pubAnalytics.totals.totalClicks).toBe(2);
    expect(pubAnalytics.totals.testModeEvents).toBeGreaterThanOrEqual(2);
    expect(pubAnalytics.totals.billableEvents).toBe(0);
    expect(pubAnalytics.byFormat.banner.clicks).toBe(1);
    expect(pubAnalytics.byFormat.video.clicks).toBe(1);
    expect(pubAnalytics.totalEarningsMinor).toBe(0);

    const advAnalytics = await getAdvertiserAnalytics(db, advOrgId, advUser.user.id);
    expect(advAnalytics.totals.totalDeliveries).toBeGreaterThanOrEqual(2);
    expect(advAnalytics.totals.validClicks).toBe(2);
    expect(advAnalytics.totals.billableEvents).toBe(0);
    expect(advAnalytics.creatives.length).toBe(2);

    // Cross-tenant isolation: pubUser cannot read advOrg analytics
    await expect(getAdvertiserAnalytics(db, advOrgId, pubUser.user.id)).rejects.toThrow();

    // Financial reconciliation: 0 findings
    const recon = await runFinancialReconciliation(db);
    expect(recon.findings.length).toBe(0);
  });
});
