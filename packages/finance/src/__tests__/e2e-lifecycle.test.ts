// @vitest-environment jsdom
import crypto from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { EVENT_SCHEMA_VERSION } from "@aarise/contracts";
import {
  applyMigrationsToPglite,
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
import { decideAd, type SigningKeyRing } from "@aarise/delivery";
import { createAariseClient } from "@aarise/sdk-web";
import { IwinAdsAdapter } from "@aarise/iwin-adapter";
import {
  creditSandboxWallet,
  getAdvertiserWallet,
  getPublisherEarningsSummary,
  processMeasurementEvent,
  reserveCampaignBudget,
  runFinancialReconciliation,
} from "@aarise/finance";
import { getSuperAdminOverview } from "@aarise/admin";

const KEY_RING: SigningKeyRing = {
  activeKeyId: "k1",
  keys: { k1: "e2e-local-signing-key-at-least-32-bytes" },
};

describe("Complete 20-Step Local End-to-End Integration Acceptance Test", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("executes all 20 workflow steps from Account A/B/C & Super Admin through SDK, IWin, Events & Reconciliation", async () => {
    const ctx = { requestId: "req-e2e-20" };

    // 1–4. Create Advertiser (A), External Publisher (B), IWin Publisher (C), and Super Admin
    const advUser = await registerUser(
      db,
      { email: "e2e_adv@aarise.local", password: "StrongPassword123!", fullName: "Account A" },
      ctx,
    );
    const extPubUser = await registerUser(
      db,
      { email: "e2e_pub@aarise.local", password: "StrongPassword123!", fullName: "Account B" },
      ctx,
    );
    const iwinUser = await registerUser(
      db,
      { email: "e2e_iwin@aarise.local", password: "StrongPassword123!", fullName: "Account C" },
      ctx,
    );
    const superAdmin = await registerUser(
      db,
      { email: "e2e_admin@aarise.local", password: "StrongPassword123!", fullName: "Super Admin" },
      ctx,
    );
    await db.insert(staffRoleAssignments).values([
      { userId: superAdmin.user.id, roleKey: "super_admin" },
      { userId: superAdmin.user.id, roleKey: "advertiser_reviewer" },
      { userId: superAdmin.user.id, roleKey: "publisher_reviewer" },
      { userId: superAdmin.user.id, roleKey: "moderator" },
      { userId: superAdmin.user.id, roleKey: "auditor" },
    ]);

    const advOrg = await createOrganization(
      db,
      advUser.user.id,
      {
        legalName: "Acme EdTech Pvt Ltd",
        displayName: "Acme EdTech",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["advertiser"],
      },
      ctx,
    );
    const extPubOrg = await createOrganization(
      db,
      extPubUser.user.id,
      {
        legalName: "TechBlog Media Pvt Ltd",
        displayName: "TechBlog Media",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["publisher"],
      },
      ctx,
    );
    const iwinOrg = await createOrganization(
      db,
      iwinUser.user.id,
      {
        legalName: "IWin Learning Pvt Ltd",
        displayName: "IWin Learning",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["publisher"],
      },
      ctx,
    );

    // 5. Approve Advertiser
    const advProf = await upsertAdvertiserProfile(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        entityType: "business",
        legalName: "Acme EdTech Pvt Ltd",
        displayName: "Acme EdTech",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://acme.example.com",
        businessCategory: "education",
        contactName: "Account A",
        contactEmail: "e2e_adv@aarise.local",
        contactPhone: "+919876543210",
        addressLine1: "1 MG Road",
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
      superAdmin.user.id,
      ["advertiser_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Verified" },
      ctx,
    );

    // 6. Approve External Publisher & local dev property + ad unit
    const extProf = await upsertPublisherProfile(
      db,
      extPubOrg.organization.id,
      extPubUser.user.id,
      {
        entityType: "business",
        legalName: "TechBlog Media Pvt Ltd",
        displayName: "TechBlog Media",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://techblog.example.com",
        publisherCategory: "education",
        contactName: "Account B",
        contactEmail: "e2e_pub@aarise.local",
        contactPhone: "+919876543211",
        addressLine1: "2 MG Road",
        city: "Bengaluru",
        state: "KA",
        postalCode: "560001",
      },
      ctx,
    );
    await submitPublisherProfile(db, extPubOrg.organization.id, extPubUser.user.id, ctx);
    await reviewPublisherProfile(
      db,
      extProf.id,
      superAdmin.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Verified" },
      ctx,
    );

    const extProp = await createProperty(
      db,
      extPubOrg.organization.id,
      extPubUser.user.id,
      {
        propertyType: "website",
        displayName: "TechBlog Local",
        domainOrPackage: "techblog.localhost",
        category: "education",
        audienceContext: "general",
        countryCodes: ["IN"],
        languages: ["en"],
      },
      ctx,
      { allowLocalDevDomain: true },
    );
    const extChal = await createVerificationChallenge(
      db,
      extPubOrg.organization.id,
      extProp.id,
      extPubUser.user.id,
      { method: "dns_txt" },
      ctx,
    );
    await verifyPropertyOwnership(
      db,
      extPubOrg.organization.id,
      extProp.id,
      extPubUser.user.id,
      { challengeId: extChal.id },
      ctx,
      { allowLocalDevDomain: true },
    );
    await submitPropertyForReview(db, extPubOrg.organization.id, extProp.id, extPubUser.user.id, ctx);
    await reviewPublisherProperty(
      db,
      extProp.id,
      superAdmin.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );
    const extUnit = await createAdUnit(
      db,
      extPubOrg.organization.id,
      extPubUser.user.id,
      {
        propertyId: extProp.id,
        name: "External Sidebar",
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
    await submitAdUnit(db, extPubOrg.organization.id, extUnit.id, extPubUser.user.id, ctx);
    await reviewAdUnit(
      db,
      extUnit.id,
      superAdmin.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    // 7–8. Approve IWin Publisher, Student & Institute Properties, and Ad Units
    const iwinProf = await upsertPublisherProfile(
      db,
      iwinOrg.organization.id,
      iwinUser.user.id,
      {
        entityType: "business",
        legalName: "IWin Learning Pvt Ltd",
        displayName: "IWin Learning",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://iwin.example.com",
        publisherCategory: "education",
        contactName: "Account C",
        contactEmail: "e2e_iwin@aarise.local",
        contactPhone: "+919876543212",
        addressLine1: "3 MG Road",
        city: "Bengaluru",
        state: "KA",
        postalCode: "560001",
      },
      ctx,
    );
    await submitPublisherProfile(db, iwinOrg.organization.id, iwinUser.user.id, ctx);
    await reviewPublisherProfile(
      db,
      iwinProf.id,
      superAdmin.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    const iwinStudentProp = await createProperty(
      db,
      iwinOrg.organization.id,
      iwinUser.user.id,
      {
        propertyType: "website",
        displayName: "IWin Student Portal",
        domainOrPackage: "student.iwin.localhost",
        category: "education",
        audienceContext: "student_portal",
        countryCodes: ["IN"],
        languages: ["en"],
      },
      ctx,
      { allowLocalDevDomain: true },
    );
    const sChal = await createVerificationChallenge(
      db,
      iwinOrg.organization.id,
      iwinStudentProp.id,
      iwinUser.user.id,
      { method: "dns_txt" },
      ctx,
    );
    await verifyPropertyOwnership(
      db,
      iwinOrg.organization.id,
      iwinStudentProp.id,
      iwinUser.user.id,
      { challengeId: sChal.id },
      ctx,
      { allowLocalDevDomain: true },
    );
    await submitPropertyForReview(
      db,
      iwinOrg.organization.id,
      iwinStudentProp.id,
      iwinUser.user.id,
      ctx,
    );
    await reviewPublisherProperty(
      db,
      iwinStudentProp.id,
      superAdmin.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );
    const iwinStudentUnit = await createAdUnit(
      db,
      iwinOrg.organization.id,
      iwinUser.user.id,
      {
        propertyId: iwinStudentProp.id,
        name: "student_dashboard",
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
    await submitAdUnit(db, iwinOrg.organization.id, iwinStudentUnit.id, iwinUser.user.id, ctx);
    await reviewAdUnit(
      db,
      iwinStudentUnit.id,
      superAdmin.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    // 9–11. Create Campaign & Creative, Approve, and Sandbox Fund
    const camp = await createCampaign(
      db,
      advOrg.organization.id,
      advUser.user.id,
      {
        name: "E2E Sandbox Campaign",
        objective: "traffic",
        pricingModel: "cpc",
        currency: "INR",
        unitPriceMinor: 500,
        totalBudgetMinor: 50_000,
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
    await submitCampaign(db, advOrg.organization.id, camp.id, advUser.user.id, ctx);
    await reviewCampaign(
      db,
      camp.id,
      superAdmin.user.id,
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
        name: "E2E Native Ad",
        format: "native",
        headline: "Prepare Smarter for Exams",
        body: "Practice tests and guided study plans.",
        ctaText: "Start Free",
        destinationUrl: "https://acme.example.com/start",
      },
      ctx,
    );
    await submitCreative(db, advOrg.organization.id, creative.id, advUser.user.id, ctx);
    await reviewCreative(
      db,
      creative.id,
      superAdmin.user.id,
      ["moderator"],
      true,
      { decision: "approve", reasonCode: "OK", notes: "Approved" },
      ctx,
    );

    await creditSandboxWallet(
      db,
      advOrg.organization.id,
      advUser.user.id,
      100_000,
      "INR",
      "e2e-dep-1",
      ctx,
    );
    await reserveCampaignBudget(
      db,
      advOrg.organization.id,
      camp.id,
      advUser.user.id,
      50_000,
      "e2e-res-1",
      ctx,
    );

    // 12–17. Wire SDK & IWin Adapter to real Delivery + Events backend, render, track, and verify ZERO financial impact in testMode
    const wiredFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (url.endsWith("/api/v1/delivery/requests")) {
        const res = await decideAd(db, body, { keyRing: KEY_RING, frequencySalt: "e2e" });
        return new Response(JSON.stringify({ data: res }), { status: 200 });
      }
      if (url.endsWith("/api/v1/events/batch")) {
        const results = [];
        for (const ev of body.events) {
          results.push(await processMeasurementEvent(db, ev, KEY_RING));
        }
        return new Response(JSON.stringify({ data: { results } }), { status: 202 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const extContainer = document.createElement("div");
    const sdkClient = createAariseClient({
      apiBaseUrl: "http://localhost:3000",
      publisherId: extPubOrg.organization.id,
      propertyId: extProp.id,
      testMode: true,
      fetchImpl: wiredFetch,
    });
    const renderedSpy = vi.fn();
    sdkClient.mountSlot({
      adUnitId: extUnit.id,
      container: extContainer,
      supportedFormats: ["native"],
      contextCategory: "education",
      onRendered: renderedSpy,
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(renderedSpy).toHaveBeenCalledTimes(1);
    expect(extContainer.textContent).toContain("Sponsored (Test)");
    expect(extContainer.textContent).toContain("Prepare Smarter for Exams");

    // IWin Student Dashboard allowed, prohibited zones & academic data rejected
    const iwinContainer = document.createElement("div");
    const iwinAdapter = new IwinAdsAdapter({
      apiBaseUrl: "http://localhost:3000",
      publisherId: iwinOrg.organization.id,
      portal: "student_portal",
      propertyId: iwinStudentProp.id,
      testMode: true,
      fetchImpl: wiredFetch,
    });
    iwinAdapter.mountPlacement({
      zone: "student_dashboard",
      adUnitId: iwinStudentUnit.id,
      container: iwinContainer,
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(iwinContainer.textContent).toContain("Prepare Smarter for Exams");

    // 18–19. Prohibited zone & academic data rejected
    const blockedSpy = vi.fn();
    iwinAdapter.mountPlacement({
      zone: "mock_test",
      adUnitId: iwinStudentUnit.id,
      container: document.createElement("div"),
      onBlocked: blockedSpy,
    });
    expect(blockedSpy).toHaveBeenCalledWith("PROHIBITED_IWIN_ZONE:mock_test");
    expect(() =>
      iwinAdapter.mountPlacement({
        zone: "student_dashboard",
        adUnitId: iwinStudentUnit.id,
        container: document.createElement("div"),
        extraMetadata: { marks: 99 },
      }),
    ).toThrow(/privacy violation/);

    // Test-mode click has ZERO financial impact
    const clickEl = extContainer.querySelector("a")!;
    clickEl.click();
    await new Promise((r) => setTimeout(r, 50));

    // 20. Verify wallets, zero publisher payable from test events, Super Admin overview & reconciliation
    const walletAfter = await getAdvertiserWallet(db, advOrg.organization.id, advUser.user.id);
    expect(walletAfter.spentMinor).toBe(0);
    const pubEarnings = await getPublisherEarningsSummary(
      db,
      extPubOrg.organization.id,
      extPubUser.user.id,
    );
    expect(pubEarnings.totalMinor).toBe(0);

    const overview = await getSuperAdminOverview(db, ["super_admin"], true);
    expect(overview.totals.adDecisions).toBeGreaterThanOrEqual(2);
    expect(overview.finance.reconciled).toBe(true);

    const recon = await runFinancialReconciliation(db);
    expect(recon.reconciled).toBe(true);
    expect(recon.findings).toEqual([]);
  });
});
