import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { PERMISSIONS } from "@aarise/contracts";
import {
  applyMigrationsToPglite,
  createTestPgliteClient,
  marketEnablement,
  revenueShareAgreements,
  seedSandboxBaseline,
  type Database,
} from "@aarise/database";
import {
  acceptOrganizationInvitation,
  computeTotpCode,
  confirmAndEnableMfa,
  createOrganization,
  getOrganizationForMember,
  inviteOrganizationMember,
  listOrganizationAuditLogs,
  listOrganizationMembers,
  loginUser,
  registerUser,
  requireStaffPermission,
  setupMfa,
  updateOrganizationMember,
  validateSession,
} from "@aarise/auth";

const TEST_MFA_KEY = "test-only-mfa-encryption-key-32-bytes-minimum";

describe("Phase 1 Auth, MFA, Multi-Tenant Isolation & Sandbox Baseline", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("seeds India (IN / INR) enabled, USD disabled, live payments/payouts disabled, and 70/30 sandbox rev-share", async () => {
    const markets = await db.select().from(marketEnablement);
    const india = markets.find((m) => m.countryCode === "IN");
    const us = markets.find((m) => m.countryCode === "US");

    expect(india).toBeDefined();
    expect(india?.isEnabled).toBe(true);
    expect(india?.defaultCurrency).toBe("INR");
    expect(india?.livePaymentsEnabled).toBe(false);
    expect(india?.livePayoutsEnabled).toBe(false);

    expect(us).toBeDefined();
    expect(us?.isEnabled).toBe(false);

    const revShares = await db.select().from(revenueShareAgreements);
    expect(revShares.length).toBe(1);
    expect(revShares[0]?.publisherShareBps).toBe(7000);
    expect(revShares[0]?.platformShareBps).toBe(3000);
    expect(revShares[0]?.isSandbox).toBe(true);
  });

  it("supports registration, password verification, TOTP MFA, and session lifecycle", async () => {
    const ctx = { requestId: "req-auth-1" };
    const reg = await registerUser(
      db,
      { email: "alice@example.com", password: "StrongPassword123!", fullName: "Alice" },
      ctx,
    );
    expect(reg.user.email).toBe("alice@example.com");

    // Duplicate email rejected
    await expect(
      registerUser(
        db,
        { email: "alice@example.com", password: "StrongPassword123!", fullName: "Alice" },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "EMAIL_EXISTS", statusCode: 409 });

    // Wrong password rejected
    await expect(
      loginUser(
        db,
        { email: "alice@example.com", password: "WrongPassword!" },
        TEST_MFA_KEY,
        ctx,
      ),
    ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS", statusCode: 401 });

    // Valid session
    const sessionAuth = await validateSession(db, reg.sessionToken);
    expect(sessionAuth?.user.id).toBe(reg.user.id);

    // Setup & enable MFA
    const mfa = await setupMfa(db, reg.user.id, TEST_MFA_KEY);
    const step = Math.floor(Date.now() / 30_000);
    const validCode = computeTotpCode(mfa.secret, step);
    await confirmAndEnableMfa(
      db,
      reg.user.id,
      sessionAuth!.session.id,
      validCode,
      TEST_MFA_KEY,
      ctx,
    );

    // Login without TOTP fails once MFA is enabled
    await expect(
      loginUser(
        db,
        { email: "alice@example.com", password: "StrongPassword123!" },
        TEST_MFA_KEY,
        ctx,
      ),
    ).rejects.toMatchObject({ code: "MFA_CODE_REQUIRED", statusCode: 401 });

    // Login with TOTP succeeds
    const mfaLogin = await loginUser(
      db,
      {
        email: "alice@example.com",
        password: "StrongPassword123!",
        totpCode: computeTotpCode(mfa.secret, Math.floor(Date.now() / 30_000)),
      },
      TEST_MFA_KEY,
      ctx,
    );
    expect(mfaLogin.user.mfaEnabled).toBe(true);
  });

  it("enforces market enablement, multi-tenant isolation, RBAC, and last-owner protection", async () => {
    const ctx = { requestId: "req-org-1" };
    const ownerA = await registerUser(
      db,
      { email: "owner.a@example.com", password: "StrongPassword123!", fullName: "Owner A" },
      ctx,
    );
    const ownerB = await registerUser(
      db,
      { email: "owner.b@example.com", password: "StrongPassword123!", fullName: "Owner B" },
      ctx,
    );
    const analystUser = await registerUser(
      db,
      { email: "analyst@example.com", password: "StrongPassword123!", fullName: "Analyst" },
      ctx,
    );

    // Disabled country (US) is blocked
    await expect(
      createOrganization(
        db,
        ownerA.user.id,
        {
          legalName: "US Corp",
          displayName: "US Corp",
          entityType: "business",
          countryCode: "US",
          capabilities: ["advertiser"],
        },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "MARKET_DISABLED", statusCode: 403 });

    // Enabled country (IN) succeeds
    const orgA = await createOrganization(
      db,
      ownerA.user.id,
      {
        legalName: "Alpha Media Pvt Ltd",
        displayName: "Alpha Media",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["advertiser", "publisher"],
      },
      ctx,
    );

    // Cross-tenant isolation: ownerB cannot read orgA, members, or audit logs
    await expect(
      getOrganizationForMember(db, orgA.organization.id, ownerB.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      listOrganizationMembers(db, orgA.organization.id, ownerB.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      listOrganizationAuditLogs(db, orgA.organization.id, ownerB.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });

    // Invite analystUser to orgA
    const invite = await inviteOrganizationMember(
      db,
      orgA.organization.id,
      ownerA.user.id,
      { email: "analyst@example.com", role: "analyst" },
      ctx,
    );
    await acceptOrganizationInvitation(
      db,
      analystUser.user.id,
      "analyst@example.com",
      invite.invitationToken,
      ctx,
    );

    // Analyst can read orgA, but cannot invite members or read audit logs
    const analystOrg = await getOrganizationForMember(
      db,
      orgA.organization.id,
      analystUser.user.id,
    );
    expect(analystOrg.membership.roleKey).toBe("analyst");

    await expect(
      inviteOrganizationMember(
        db,
        orgA.organization.id,
        analystUser.user.id,
        { email: "someone@example.com", role: "analyst" },
        ctx,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });

    // Last owner cannot be demoted
    await expect(
      updateOrganizationMember(
        db,
        orgA.organization.id,
        orgA.membership.id,
        ownerA.user.id,
        { role: "analyst" },
        ctx,
      ),
    ).rejects.toMatchObject({ code: "LAST_OWNER_PROTECTED", statusCode: 409 });

    // Verify audit logs were recorded for orgA
    const logs = await listOrganizationAuditLogs(db, orgA.organization.id, ownerA.user.id);
    expect(logs.some((l) => l.action === "org.created")).toBe(true);
    expect(logs.some((l) => l.action === "org.member_joined")).toBe(true);
  });

  it("enforces MFA and separation of duties for network staff roles", () => {
    expect(() =>
      requireStaffPermission(["finance_operator"], PERMISSIONS.ADMIN_FINANCE_OPERATE, false),
    ).toThrow(/Multi-factor authentication is required/);

    expect(() =>
      requireStaffPermission(["finance_operator"], PERMISSIONS.ADMIN_FINANCE_OPERATE, true),
    ).not.toThrow();

    // Separation of duties: finance_operator cannot approve payouts
    expect(() =>
      requireStaffPermission(["finance_operator"], PERMISSIONS.ADMIN_PAYOUT_APPROVE, true),
    ).toThrow(/Missing staff permission/);

    // payout_approver can approve payouts
    expect(() =>
      requireStaffPermission(["payout_approver"], PERMISSIONS.ADMIN_PAYOUT_APPROVE, true),
    ).not.toThrow();
  });
});
