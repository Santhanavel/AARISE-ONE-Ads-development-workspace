import { and, eq, gte, lte, sql } from "drizzle-orm";
import { PERMISSIONS } from "@aarise/contracts";
import {
  adDecisions,
  billingQualificationRecords,
  campaigns,
  measurementEvents,
  publisherEarnings,
  publisherProperties,
  type Database,
} from "@aarise/database";
import { getOrgMembership, requireOrgPermission, requireStaffPermission } from "@aarise/auth";

export interface DateRangeFilter {
  from?: Date;
  to?: Date;
}

export async function getAdvertiserAnalytics(
  db: Database,
  organizationId: string,
  userId: string,
  range?: DateRangeFilter,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_REPORTS_READ);

  const campRows = await db
    .select()
    .from(campaigns)
    .where(eq(campaigns.organizationId, organizationId));

  const results = [];
  for (const c of campRows) {
    const conds = [eq(measurementEvents.campaignId, c.id)];
    if (range?.from) conds.push(gte(measurementEvents.eventTime, range.from));
    if (range?.to) conds.push(lte(measurementEvents.eventTime, range.to));

    const [evStats] = await db
      .select({
        rawEvents: sql<number>`count(*)::int`,
        validImpressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND ${measurementEvents.ivtStatus} = 'clean' THEN 1 ELSE 0 END), 0)::int`,
        validClicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND ${measurementEvents.ivtStatus} = 'clean' THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(measurementEvents)
      .where(and(...conds));

    const [spendRow] = await db
      .select({
        spendMinor: sql<number>`COALESCE(SUM(${billingQualificationRecords.grossAmountMinor}), 0)::int`,
      })
      .from(billingQualificationRecords)
      .where(
        and(
          eq(billingQualificationRecords.campaignId, c.id),
          eq(billingQualificationRecords.status, "qualified"),
        ),
      );

    const validImpressions = Number(evStats?.validImpressions ?? 0);
    const validClicks = Number(evStats?.validClicks ?? 0);
    const ctrPercent =
      validImpressions > 0 ? Number(((validClicks / validImpressions) * 100).toFixed(2)) : 0;

    results.push({
      campaignId: c.id,
      campaignName: c.name,
      pricingModel: c.pricingModel,
      approvalStatus: c.approvalStatus,
      fundingStatus: c.fundingStatus,
      currency: c.currency,
      totalBudgetMinor: c.totalBudgetMinor,
      spendMinor: Number(spendRow?.spendMinor ?? 0),
      rawEvents: Number(evStats?.rawEvents ?? 0),
      validImpressions,
      validClicks,
      ctrPercent,
    });
  }

  return {
    reportingTimezone: "UTC",
    sandboxData: true,
    campaigns: results,
  };
}

export async function getPublisherAnalytics(
  db: Database,
  organizationId: string,
  userId: string,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_REPORTS_READ);

  const props = await db
    .select()
    .from(publisherProperties)
    .where(eq(publisherProperties.organizationId, organizationId));

  const propertyStats = [];
  for (const p of props) {
    const [decStats] = await db
      .select({
        totalRequests: sql<number>`count(*)::int`,
        filledRequests: sql<number>`COALESCE(SUM(CASE WHEN ${adDecisions.decision} IN ('filled', 'house_ad') THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(adDecisions)
      .where(eq(adDecisions.propertyId, p.id));

    const [evStats] = await db
      .select({
        validImpressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND ${measurementEvents.ivtStatus} = 'clean' THEN 1 ELSE 0 END), 0)::int`,
        validClicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND ${measurementEvents.ivtStatus} = 'clean' THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(measurementEvents)
      .where(eq(measurementEvents.propertyId, p.id));

    const totalRequests = Number(decStats?.totalRequests ?? 0);
    const filledRequests = Number(decStats?.filledRequests ?? 0);
    const fillRatePercent =
      totalRequests > 0 ? Number(((filledRequests / totalRequests) * 100).toFixed(2)) : 0;

    propertyStats.push({
      propertyId: p.id,
      displayName: p.displayName,
      audienceContext: p.audienceContext,
      totalRequests,
      filledRequests,
      fillRatePercent,
      validImpressions: Number(evStats?.validImpressions ?? 0),
      validClicks: Number(evStats?.validClicks ?? 0),
    });
  }

  const [earningsRow] = await db
    .select({
      totalEarningsMinor: sql<number>`COALESCE(SUM(${publisherEarnings.publisherShareMinor}), 0)::int`,
    })
    .from(publisherEarnings)
    .where(eq(publisherEarnings.publisherOrgId, organizationId));

  return {
    reportingTimezone: "UTC",
    sandboxData: true,
    totalEarningsMinor: Number(earningsRow?.totalEarningsMinor ?? 0),
    properties: propertyStats,
  };
}

export async function getPlatformAnalytics(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);

  const byMarket = await db
    .select({
      countryCode: adDecisions.countryCode,
      requests: sql<number>`count(*)::int`,
      filled: sql<number>`COALESCE(SUM(CASE WHEN ${adDecisions.decision} IN ('filled', 'house_ad') THEN 1 ELSE 0 END), 0)::int`,
    })
    .from(adDecisions)
    .groupBy(adDecisions.countryCode);

  const byIvt = await db
    .select({
      ivtStatus: measurementEvents.ivtStatus,
      count: sql<number>`count(*)::int`,
    })
    .from(measurementEvents)
    .groupBy(measurementEvents.ivtStatus);

  return {
    reportingTimezone: "UTC",
    sandboxData: true,
    byMarket,
    byIvt,
  };
}

export function rowsToCsv(rows: readonly Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]!);
  const escapeCell = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCell(row[h])).join(","));
  }
  return lines.join("\n");
}
