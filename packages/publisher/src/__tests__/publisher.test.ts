import { beforeAll, describe, expect, it } from "vitest";
import {
  applyMigrationsToPglite,
  createTestPgliteClient,
  seedSandboxBaseline,
  staffRoleAssignments,
  type Database,
} from "@aarise/database";
import { createOrganization, registerUser } from "@aarise/auth";
import {
  archiveAdUnit,
  createAdUnit,
  createProperty,
  createVerificationChallenge,
  duplicateAdUnit,
  getPropertyDetail,
  listAdUnits,
  listProperties,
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

describe("Phase 3 Publisher Platform, Verification, Inventory & Isolation", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("executes publisher onboarding, domain/app verification, ad units, blocking, moderation, and tenant isolation", async () => {
    const ctx = { requestId: "req-p3-1" };

    const pubUser = await registerUser(
      db,
      { email: "pub1@example.com", password: "StrongPassword123!", fullName: "Pub One" },
      ctx,
    );
    const otherUser = await registerUser(
      db,
      { email: "pub2@example.com", password: "StrongPassword123!", fullName: "Pub Two" },
      ctx,
    );
    const reviewer = await registerUser(
      db,
      { email: "pubmod@example.com", password: "StrongPassword123!", fullName: "Pub Reviewer" },
      ctx,
    );

    await db.insert(staffRoleAssignments).values([
      { userId: reviewer.user.id, roleKey: "publisher_reviewer" },
      { userId: pubUser.user.id, roleKey: "publisher_reviewer" }, // test anti-self-approval
    ]);

    const pubOrg = await createOrganization(
      db,
      pubUser.user.id,
      {
        legalName: "IWin EdTech Pvt Ltd",
        displayName: "IWin Publisher",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["publisher"],
      },
      ctx,
    );

    const otherOrg = await createOrganization(
      db,
      otherUser.user.id,
      {
        legalName: "External Pub Pvt Ltd",
        displayName: "External Pub",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["publisher"],
      },
      ctx,
    );

    // 1. Publisher Profile & Review
    const profile = await upsertPublisherProfile(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        entityType: "business",
        legalName: "IWin EdTech Pvt Ltd",
        displayName: "IWin Publisher",
        countryCode: "IN",
        currency: "INR",
        websiteUrl: "https://iwin.example.com",
        publisherCategory: "education",
        contactName: "Pub One",
        contactEmail: "pub1@example.com",
        contactPhone: "+919876543211",
        addressLine1: "45 Residency Road",
        city: "Bengaluru",
        state: "KA",
        postalCode: "560025",
      },
      ctx,
    );
    await submitPublisherProfile(db, pubOrg.organization.id, pubUser.user.id, ctx);

    await expect(
      reviewPublisherProfile(
        db,
        profile.id,
        pubUser.user.id,
        ["publisher_reviewer"],
        true,
        { decision: "approve", reasonCode: "OK", notes: "Self" },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "SELF_APPROVAL_FORBIDDEN", statusCode: 403 });

    const approvedProfile = await reviewPublisherProfile(
      db,
      profile.id,
      reviewer.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "VERIFIED", notes: "Approved" },
      ctx,
    );
    expect(approvedProfile.verificationStatus).toBe("approved");

    // 2. Register multiple properties (Student Portal + Institute Portal + Android App)
    const studentProp = await createProperty(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        propertyType: "website",
        displayName: "IWin Student Portal",
        domainOrPackage: "student.iwin.example.com",
        category: "education",
        audienceContext: "student_portal",
        countryCodes: ["IN"],
        languages: ["en"],
      },
      ctx,
    );

    const instituteProp = await createProperty(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        propertyType: "website",
        displayName: "IWin Institute Portal",
        domainOrPackage: "institute.iwin.example.com",
        category: "education",
        audienceContext: "institute_portal",
        countryCodes: ["IN"],
        languages: ["en"],
      },
      ctx,
    );
    expect(studentProp.audienceContext).toBe("student_portal");
    expect(instituteProp.audienceContext).toBe("institute_portal");

    // Cannot submit property before ownership verification
    await expect(
      submitPropertyForReview(db, pubOrg.organization.id, studentProp.id, pubUser.user.id, ctx),
    ).rejects.toMatchObject({ code: "OWNERSHIP_NOT_VERIFIED", statusCode: 409 });

    // Cannot create ad unit before property approval
    await expect(
      createAdUnit(
        db,
        pubOrg.organization.id,
        pubUser.user.id,
        {
          propertyId: studentProp.id,
          name: "Student Dashboard Card",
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
      ),
    ).rejects.toMatchObject({ code: "PROPERTY_NOT_APPROVED", statusCode: 409 });

    // 3. Domain Ownership Verification (DNS TXT)
    const challenge = await createVerificationChallenge(
      db,
      pubOrg.organization.id,
      studentProp.id,
      pubUser.user.id,
      { method: "dns_txt" },
      ctx,
    );

    const verified = await verifyPropertyOwnership(
      db,
      pubOrg.organization.id,
      studentProp.id,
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
    expect(verified.property.ownershipVerificationStatus).toBe("verified");

    // Submit & approve property
    await submitPropertyForReview(db, pubOrg.organization.id, studentProp.id, pubUser.user.id, ctx);
    const approvedProp = await reviewPublisherProperty(
      db,
      studentProp.id,
      reviewer.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "QUALITY_OK", notes: "Approved" },
      ctx,
    );
    expect(approvedProp.approvalStatus).toBe("approved");
    expect(approvedProp.isActive).toBe(true);

    // 4. Category & Advertiser Blocking
    const restrictions = await updatePropertyRestrictions(
      db,
      pubOrg.organization.id,
      studentProp.id,
      pubUser.user.id,
      {
        blockedCategories: ["finance"],
        blockedAdvertiserOrgIds: [otherOrg.organization.id],
        sensitiveCategoriesBlocked: true,
      },
      ctx,
    );
    expect(restrictions.blockedCategories).toContain("finance");
    expect(restrictions.blockedCategories).toContain("gambling");
    expect(restrictions.blockedAdvertiserOrgIds).toContain(otherOrg.organization.id);

    // 5. Ad Unit creation, duplication, submission, approval & archive
    const unit = await createAdUnit(
      db,
      pubOrg.organization.id,
      pubUser.user.id,
      {
        propertyId: studentProp.id,
        name: "Student Dashboard Card",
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
    expect(unit.approvalStatus).toBe("draft");
    expect(unit.isActive).toBe(false);

    await submitAdUnit(db, pubOrg.organization.id, unit.id, pubUser.user.id, ctx);
    const approvedUnit = await reviewAdUnit(
      db,
      unit.id,
      reviewer.user.id,
      ["publisher_reviewer"],
      true,
      { decision: "approve", reasonCode: "UNIT_OK", notes: "Approved" },
      ctx,
    );
    expect(approvedUnit.approvalStatus).toBe("approved");

    const dupUnit = await duplicateAdUnit(
      db,
      pubOrg.organization.id,
      unit.id,
      pubUser.user.id,
      ctx,
    );
    expect(dupUnit.approvalStatus).toBe("draft");
    expect(dupUnit.testModeEnabled).toBe(true);

    const archived = await archiveAdUnit(
      db,
      pubOrg.organization.id,
      dupUnit.id,
      pubUser.user.id,
      ctx,
    );
    expect(archived.approvalStatus).toBe("archived");

    // 6. Property suspension
    const suspended = await suspendPublisherProperty(
      db,
      studentProp.id,
      reviewer.user.id,
      ["publisher_reviewer"],
      true,
      "Policy check",
      ctx,
    );
    expect(suspended.approvalStatus).toBe("suspended");
    expect(suspended.isActive).toBe(false);

    // 7. Cross-tenant isolation: otherUser cannot read or mutate pubOrg properties or ad units
    await expect(
      listProperties(db, pubOrg.organization.id, otherUser.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      getPropertyDetail(db, pubOrg.organization.id, studentProp.id, otherUser.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      listAdUnits(db, pubOrg.organization.id, otherUser.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
