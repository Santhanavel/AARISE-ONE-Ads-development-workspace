import { beforeAll, describe, expect, it } from "vitest";
import {
  applyMigrationsToPglite,
  createTestPgliteClient,
  seedSandboxBaseline,
  type Database,
} from "@aarise/database";
import { createOrganization, registerUser } from "@aarise/auth";
import {
  createNotification,
  createSupportTicket,
  getAdminFinanceOverview,
  getAdvertiserAnalytics,
  getPlatformAnalytics,
  getPublisherAnalytics,
  getSuperAdminOverview,
  getTicketThreadForOrg,
  isPlatformSwitchHalted,
  listAuditLogsAdmin,
  listUserNotifications,
  markNotificationRead,
  replySupportTicketAdmin,
  rowsToCsv,
  setPlatformKillSwitch,
  updateOrganizationStatusAdmin,
} from "@aarise/admin";

describe("Phase 7 Admin, Security, Analytics, Support, Notifications & Kill Switches", () => {
  let db: Database;

  beforeAll(async () => {
    const { client, db: pgliteDb } = createTestPgliteClient();
    await applyMigrationsToPglite(client);
    await seedSandboxBaseline(pgliteDb);
    db = pgliteDb;
  });

  it("enforces MFA, RBAC separation of duties, kill switches, support note privacy, notifications, and analytics isolation", async () => {
    const ctx = { requestId: "req-p7-1" };

    const tenantA = await registerUser(
      db,
      { email: "p7a@example.com", password: "StrongPassword123!", fullName: "Tenant A" },
      ctx,
    );
    const tenantB = await registerUser(
      db,
      { email: "p7b@example.com", password: "StrongPassword123!", fullName: "Tenant B" },
      ctx,
    );
    const admin = await registerUser(
      db,
      { email: "p7admin@example.com", password: "StrongPassword123!", fullName: "Super Admin" },
      ctx,
    );

    const orgA = await createOrganization(
      db,
      tenantA.user.id,
      {
        legalName: "Org A Pvt Ltd",
        displayName: "Org A",
        entityType: "business",
        countryCode: "IN",
        capabilities: ["advertiser", "publisher"],
      },
      ctx,
    );

    // 1. MFA gate on Super Admin overview
    await expect(
      getSuperAdminOverview(db, ["super_admin"], false),
    ).rejects.toMatchObject({ code: "MFA_REQUIRED", statusCode: 403 });

    // Non-admin cannot access overview or finance console
    await expect(
      getSuperAdminOverview(db, ["support_operator"], true),
    ).rejects.toMatchObject({ statusCode: 403 });

    const overview = await getSuperAdminOverview(db, ["super_admin"], true);
    expect(overview.reportingTimezone).toBe("UTC");
    expect(overview.finance.reconciled).toBe(true);

    // 2. Finance console & platform analytics + CSV
    const finOverview = await getAdminFinanceOverview(db, ["auditor"], true);
    expect(finOverview.reconciliation.reconciled).toBe(true);

    const platAnalytics = await getPlatformAnalytics(db, ["auditor"], true);
    expect(platAnalytics.reportingTimezone).toBe("UTC");
    const csv = rowsToCsv([{ countryCode: "IN", requests: 10, filled: 8 }]);
    expect(csv).toContain("countryCode,requests,filled");
    expect(csv).toContain("IN,10,8");

    // 3. Tenant isolation on advertiser & publisher analytics
    await expect(
      getAdvertiserAnalytics(db, orgA.organization.id, tenantB.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      getPublisherAnalytics(db, orgA.organization.id, tenantB.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });

    const advReport = await getAdvertiserAnalytics(db, orgA.organization.id, tenantA.user.id);
    expect(advReport.sandboxData).toBe(true);

    // 4. Support tickets & internal note privacy
    const ticket = await createSupportTicket(
      db,
      tenantA.user.id,
      orgA.organization.id,
      {
        category: "billing_dispute",
        priority: "high",
        subject: "Question on invoice",
        description: "Need clarification on campaign spend.",
      },
      ctx,
    );

    await replySupportTicketAdmin(
      db,
      ticket.id,
      admin.user.id,
      ["support_operator"],
      true,
      { body: "Internal fraud check passed", isInternalNote: true, newStatus: "in_progress" },
      ctx,
    );
    await replySupportTicketAdmin(
      db,
      ticket.id,
      admin.user.id,
      ["support_operator"],
      true,
      { body: "We have reviewed your account and replied.", isInternalNote: false },
      ctx,
    );

    // Tenant A sees only public reply, NEVER internal note
    const threadA = await getTicketThreadForOrg(
      db,
      orgA.organization.id,
      ticket.id,
      tenantA.user.id,
    );
    expect(threadA.messages.length).toBe(1);
    expect(threadA.messages[0]?.body).toBe("We have reviewed your account and replied.");

    // Tenant B cannot read Tenant A's ticket
    await expect(
      getTicketThreadForOrg(db, orgA.organization.id, ticket.id, tenantB.user.id),
    ).rejects.toMatchObject({ statusCode: 403 });

    // 5. Notifications (in_app vs sandbox email)
    const inApp = await createNotification(db, {
      userId: tenantA.user.id,
      organizationId: orgA.organization.id,
      category: "ticket_update",
      title: "Ticket Updated",
      body: "Support replied to your ticket.",
      channel: "in_app",
    });
    expect(inApp.deliveryStatus).toBe("delivered_in_app");

    const emailNotif = await createNotification(db, {
      userId: tenantA.user.id,
      organizationId: orgA.organization.id,
      category: "ticket_update",
      title: "Ticket Updated",
      body: "Support replied to your ticket.",
      channel: "email",
    });
    expect(emailNotif.deliveryStatus).toBe("sent_sandbox");

    const myNotifs = await listUserNotifications(db, tenantA.user.id);
    expect(myNotifs.length).toBe(2);
    await markNotificationRead(db, inApp.id, tenantA.user.id);

    // 6. Emergency Kill Switches & Org Suspension
    expect(await isPlatformSwitchHalted(db, "delivery_service")).toBe(false);
    await setPlatformKillSwitch(
      db,
      "delivery_service",
      true,
      "Emergency traffic anomaly",
      admin.user.id,
      ["super_admin"],
      true,
      ctx,
    );
    expect(await isPlatformSwitchHalted(db, "delivery_service")).toBe(true);

    await setPlatformKillSwitch(
      db,
      "delivery_service",
      false,
      "Resolved",
      admin.user.id,
      ["super_admin"],
      true,
      ctx,
    );
    expect(await isPlatformSwitchHalted(db, "delivery_service")).toBe(false);

    const suspendedOrg = await updateOrganizationStatusAdmin(
      db,
      orgA.organization.id,
      "suspended",
      "Policy hold",
      admin.user.id,
      ["super_admin"],
      true,
      ctx,
    );
    expect(suspendedOrg.status).toBe("suspended");

    const logs = await listAuditLogsAdmin(db, ["auditor"], true);
    expect(logs.some((l) => l.action === "admin.kill_switch_activated")).toBe(true);
    expect(logs.some((l) => l.action === "admin.organization_suspended")).toBe(true);
  });
});
