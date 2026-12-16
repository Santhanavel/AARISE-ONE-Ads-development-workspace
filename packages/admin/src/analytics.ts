import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { PERMISSIONS } from "@aarise/contracts";
import {
  adDecisions,
  adUnits,
  billingQualificationRecords,
  campaigns,
  creatives,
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
  let totalDeliveries = 0;
  let totalImpressions = 0;
  let totalClicks = 0;
  let totalTestModeEvents = 0;
  let totalBillableEvents = 0;
  let overallLatestEventAt: string | null = null;

  for (const c of campRows) {
    const conds = [eq(measurementEvents.campaignId, c.id)];
    if (range?.from) conds.push(gte(measurementEvents.eventTime, range.from));
    if (range?.to) conds.push(lte(measurementEvents.eventTime, range.to));

    const [decStats] = await db
      .select({
        deliveries: sql<number>`COALESCE(SUM(CASE WHEN ${adDecisions.decision} IN ('filled', 'house_ad') THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(adDecisions)
      .where(eq(adDecisions.campaignId, c.id));

    const [evStats] = await db
      .select({
        rawEvents: sql<number>`count(*)::int`,
        validImpressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
        validClicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
        testModeEvents: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0 THEN 1 ELSE 0 END), 0)::int`,
        billableEvents: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.isTest} = false AND ${measurementEvents.ivtStatus} = 'clean' AND ${measurementEvents.eventType} IN ('impression', 'click') THEN 1 ELSE 0 END), 0)::int`,
        latestEventAt: sql<string | null>`MAX(${measurementEvents.receivedAt})::text`,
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

    const deliveries = Number(decStats?.deliveries ?? 0);
    const validImpressions = Number(evStats?.validImpressions ?? 0);
    const validClicks = Number(evStats?.validClicks ?? 0);
    const testModeEvents = Number(evStats?.testModeEvents ?? 0);
    const billableEvents = Number(evStats?.billableEvents ?? 0);
    const latestEventAt = evStats?.latestEventAt ?? null;
    const ctrPercent =
      validImpressions > 0 ? Number(((validClicks / validImpressions) * 100).toFixed(2)) : 0;

    totalDeliveries += deliveries;
    totalImpressions += validImpressions;
    totalClicks += validClicks;
    totalTestModeEvents += testModeEvents;
    totalBillableEvents += billableEvents;
    if (latestEventAt && (!overallLatestEventAt || latestEventAt > overallLatestEventAt)) {
      overallLatestEventAt = latestEventAt;
    }

    results.push({
      campaignId: c.id,
      campaignName: c.name,
      pricingModel: c.pricingModel,
      approvalStatus: c.approvalStatus,
      fundingStatus: c.fundingStatus,
      currency: c.currency,
      totalBudgetMinor: c.totalBudgetMinor,
      spendMinor: Number(spendRow?.spendMinor ?? 0),
      deliveries,
      rawEvents: Number(evStats?.rawEvents ?? 0),
      validImpressions,
      validClicks,
      testModeEvents,
      billableEvents,
      latestEventAt,
      ctrPercent,
    });
  }

  const orgCreatives = await db
    .select()
    .from(creatives)
    .where(eq(creatives.organizationId, organizationId));

  const creativeStats = [];
  for (const cr of orgCreatives) {
    const conds = [eq(measurementEvents.creativeId, cr.id)];
    if (range?.from) conds.push(gte(measurementEvents.eventTime, range.from));
    if (range?.to) conds.push(lte(measurementEvents.eventTime, range.to));

    const [crEv] = await db
      .select({
        validImpressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
        validClicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
        testModeEvents: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0 THEN 1 ELSE 0 END), 0)::int`,
        latestEventAt: sql<string | null>`MAX(${measurementEvents.receivedAt})::text`,
      })
      .from(measurementEvents)
      .where(and(...conds));

    const parentCamp = campRows.find((c) => c.id === cr.campaignId);
    creativeStats.push({
      creativeId: cr.id,
      creativeName: cr.name,
      campaignId: cr.campaignId,
      campaignName: parentCamp?.name ?? cr.campaignId,
      format: cr.format,
      approvalStatus: cr.approvalStatus,
      validImpressions: Number(crEv?.validImpressions ?? 0),
      validClicks: Number(crEv?.validClicks ?? 0),
      testModeEvents: Number(crEv?.testModeEvents ?? 0),
      latestEventAt: crEv?.latestEventAt ?? null,
    });
  }

  return {
    reportingTimezone: "UTC",
    sandboxData: true,
    totals: {
      totalDeliveries,
      validImpressions: totalImpressions,
      validClicks: totalClicks,
      testModeEvents: totalTestModeEvents,
      billableEvents: totalBillableEvents,
      latestEventAt: overallLatestEventAt,
    },
    campaigns: results,
    creatives: creativeStats,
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
        validImpressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
        validClicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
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

  const [pubTotals] = await db
    .select({
      totalDeliveries: sql<number>`COALESCE(SUM(CASE WHEN ${adDecisions.decision} IN ('filled', 'house_ad') THEN 1 ELSE 0 END), 0)::int`,
    })
    .from(adDecisions)
    .where(eq(adDecisions.publisherOrgId, organizationId));

  const [pubEvTotals] = await db
    .select({
      totalImpressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
      totalClicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
      testModeEvents: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0 THEN 1 ELSE 0 END), 0)::int`,
      billableEvents: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.isTest} = false AND ${measurementEvents.ivtStatus} = 'clean' AND ${measurementEvents.eventType} IN ('impression', 'click') THEN 1 ELSE 0 END), 0)::int`,
      latestEventAt: sql<string | null>`MAX(${measurementEvents.receivedAt})::text`,
    })
    .from(measurementEvents)
    .where(eq(measurementEvents.publisherOrgId, organizationId));

  const propIds = props.map((p) => p.id);
  const unitRows =
    propIds.length > 0
      ? await db.select().from(adUnits).where(inArray(adUnits.propertyId, propIds))
      : [];

  const byAdUnit = [];
  const byFormat = {
    banner: { deliveries: 0, impressions: 0, clicks: 0 },
    video: { deliveries: 0, impressions: 0, clicks: 0 },
  };

  for (const u of unitRows) {
    const [uDec] = await db
      .select({
        deliveries: sql<number>`COALESCE(SUM(CASE WHEN ${adDecisions.decision} IN ('filled', 'house_ad') THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(adDecisions)
      .where(eq(adDecisions.adUnitId, u.id));
    const [uEv] = await db
      .select({
        impressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
        clicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
        testModeEvents: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0 THEN 1 ELSE 0 END), 0)::int`,
        latestEventAt: sql<string | null>`MAX(${measurementEvents.receivedAt})::text`,
      })
      .from(measurementEvents)
      .where(eq(measurementEvents.adUnitId, u.id));

    const deliveries = Number(uDec?.deliveries ?? 0);
    const impressions = Number(uEv?.impressions ?? 0);
    const clicks = Number(uEv?.clicks ?? 0);

    if (u.placementType === "banner") {
      byFormat.banner.deliveries += deliveries;
      byFormat.banner.impressions += impressions;
      byFormat.banner.clicks += clicks;
    } else if (u.placementType === "video") {
      byFormat.video.deliveries += deliveries;
      byFormat.video.impressions += impressions;
      byFormat.video.clicks += clicks;
    }

    byAdUnit.push({
      adUnitId: u.id,
      adUnitName: u.name,
      placementType: u.placementType,
      deliveries,
      impressions,
      clicks,
      testModeEvents: Number(uEv?.testModeEvents ?? 0),
      latestEventAt: uEv?.latestEventAt ?? null,
    });
  }

  const pubEventCreatives = await db
    .select({
      creativeId: measurementEvents.creativeId,
      campaignId: measurementEvents.campaignId,
      impressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
      clicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
      testModeEvents: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0 THEN 1 ELSE 0 END), 0)::int`,
      latestEventAt: sql<string | null>`MAX(${measurementEvents.receivedAt})::text`,
    })
    .from(measurementEvents)
    .where(eq(measurementEvents.publisherOrgId, organizationId))
    .groupBy(measurementEvents.creativeId, measurementEvents.campaignId);

  const creativeIds = pubEventCreatives
    .map((r) => r.creativeId)
    .filter((id): id is string => Boolean(id));
  const campaignIds = pubEventCreatives
    .map((r) => r.campaignId)
    .filter((id): id is string => Boolean(id));

  const creativeMeta =
    creativeIds.length > 0
      ? await db.select().from(creatives).where(inArray(creatives.id, creativeIds))
      : [];
  const campaignMeta =
    campaignIds.length > 0
      ? await db.select().from(campaigns).where(inArray(campaigns.id, campaignIds))
      : [];

  const byCreative = pubEventCreatives
    .filter((r) => r.creativeId)
    .map((r) => {
      const cr = creativeMeta.find((c) => c.id === r.creativeId);
      const ca = campaignMeta.find((c) => c.id === r.campaignId);
      return {
        creativeId: r.creativeId!,
        creativeName: cr?.name ?? r.creativeId!,
        campaignId: r.campaignId,
        campaignName: ca?.name ?? r.campaignId ?? "House / Direct",
        format: cr?.format ?? "unknown",
        impressions: Number(r.impressions ?? 0),
        clicks: Number(r.clicks ?? 0),
        testModeEvents: Number(r.testModeEvents ?? 0),
        latestEventAt: r.latestEventAt ?? null,
      };
    });

  return {
    reportingTimezone: "UTC",
    sandboxData: true,
    totalEarningsMinor: Number(earningsRow?.totalEarningsMinor ?? 0),
    totals: {
      totalDeliveries: Number(pubTotals?.totalDeliveries ?? 0),
      totalImpressions: Number(pubEvTotals?.totalImpressions ?? 0),
      totalClicks: Number(pubEvTotals?.totalClicks ?? 0),
      testModeEvents: Number(pubEvTotals?.testModeEvents ?? 0),
      billableEvents: Number(pubEvTotals?.billableEvents ?? 0),
      latestEventAt: pubEvTotals?.latestEventAt ?? null,
    },
    byAdUnit,
    byFormat,
    byCreative,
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
