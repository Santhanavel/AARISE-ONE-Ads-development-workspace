import { desc, eq, sql } from "drizzle-orm";
import { PERMISSIONS } from "@aarise/contracts";
import {
  adDecisions,
  adUnits,
  advertiserProfiles,
  advertiserWallets,
  auditLogs,
  campaigns,
  invalidTrafficCases,
  marketEnablement,
  measurementEvents,
  organizations,
  platformKillSwitches,
  publisherEarnings,
  publisherProfiles,
  publisherProperties,
  supportTickets,
  type Database,
} from "@aarise/database";
import { AuthError, requireStaffPermission, type RequestContext } from "@aarise/auth";
import { runFinancialReconciliation } from "@aarise/finance";

export async function getSuperAdminOverview(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);

  const [
    [advCount],
    [pubCount],
    [propCount],
    [unitCount],
    [campCount],
    [decisionCount],
    [eventStats],
    [ivtCount],
    [walletTotals],
    [earningsTotals],
    [ticketCount],
    markets,
    killSwitches,
    reconciliation,
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(advertiserProfiles),
    db.select({ count: sql<number>`count(*)::int` }).from(publisherProfiles),
    db.select({ count: sql<number>`count(*)::int` }).from(publisherProperties),
    db.select({ count: sql<number>`count(*)::int` }).from(adUnits),
    db.select({ count: sql<number>`count(*)::int` }).from(campaigns),
    db.select({ count: sql<number>`count(*)::int` }).from(adDecisions),
    db
      .select({
        validImpressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND ${measurementEvents.ivtStatus} = 'clean' THEN 1 ELSE 0 END), 0)::int`,
        validClicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND ${measurementEvents.ivtStatus} = 'clean' THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(measurementEvents),
    db.select({ count: sql<number>`count(*)::int` }).from(invalidTrafficCases),
    db
      .select({
        totalAvailableMinor: sql<number>`COALESCE(SUM(${advertiserWallets.availableMinor}), 0)::int`,
        totalReservedMinor: sql<number>`COALESCE(SUM(${advertiserWallets.reservedMinor}), 0)::int`,
      })
      .from(advertiserWallets),
    db
      .select({
        totalPublisherMinor: sql<number>`COALESCE(SUM(${publisherEarnings.publisherShareMinor}), 0)::int`,
        totalPlatformMinor: sql<number>`COALESCE(SUM(${publisherEarnings.platformShareMinor}), 0)::int`,
      })
      .from(publisherEarnings),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(supportTickets)
      .where(sql`${supportTickets.status} IN ('open', 'in_progress', 'escalated')`),
    db.select().from(marketEnablement),
    db.select().from(platformKillSwitches),
    runFinancialReconciliation(db),
  ]);

  return {
    reportingTimezone: "UTC",
    sandboxMode: true,
    totals: {
      advertisers: Number(advCount?.count ?? 0),
      publishers: Number(pubCount?.count ?? 0),
      properties: Number(propCount?.count ?? 0),
      adUnits: Number(unitCount?.count ?? 0),
      campaigns: Number(campCount?.count ?? 0),
      adDecisions: Number(decisionCount?.count ?? 0),
      validImpressions: Number(eventStats?.validImpressions ?? 0),
      validClicks: Number(eventStats?.validClicks ?? 0),
      ivtCases: Number(ivtCount?.count ?? 0),
      openSupportTickets: Number(ticketCount?.count ?? 0),
    },
    finance: {
      currency: "INR",
      advertiserAvailableMinor: Number(walletTotals?.totalAvailableMinor ?? 0),
      advertiserReservedMinor: Number(walletTotals?.totalReservedMinor ?? 0),
      publisherEarningsMinor: Number(earningsTotals?.totalPublisherMinor ?? 0),
      platformRevenueMinor: Number(earningsTotals?.totalPlatformMinor ?? 0),
      reconciled: reconciliation.reconciled,
      reconciliationFindingsCount: reconciliation.findings.length,
    },
    markets,
    killSwitches,
  };
}

export async function listOrganizationsAdmin(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);
  return db.select().from(organizations).orderBy(desc(organizations.createdAt)).limit(100);
}

export async function updateOrganizationStatusAdmin(
  db: Database,
  organizationId: string,
  newStatus: "active" | "restricted" | "suspended",
  reason: string,
  staffUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_SYSTEM_MANAGE, mfaVerified);

  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);

  if (!org) throw new AuthError("NOT_FOUND", "Organization not found", 404);

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(organizations)
      .set({ status: newStatus, updatedAt: new Date() })
      .where(eq(organizations.id, organizationId))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: staffUserId,
      organizationId,
      action: `admin.organization_${newStatus}`,
      targetType: "organization",
      targetId: organizationId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { previousStatus: org.status, newStatus, reason },
    });

    return updated!;
  });
}

export async function listAuditLogsAdmin(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  limit = 100,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);
  return db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(Math.min(Math.max(limit, 1), 200));
}
