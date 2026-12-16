import { desc, eq, inArray, sql } from "drizzle-orm";
import { PERMISSIONS, type CreativeFormat } from "@aarise/contracts";
import {
  adDecisions,
  adUnits,
  advertiserProfiles,
  advertiserWallets,
  auditLogs,
  campaigns,
  creatives,
  creativeVersions,
  measurementEvents,
  organizationMemberships,
  organizations,
  publisherEarnings,
  publisherProfiles,
  publisherProperties,
  users,
  type Database,
} from "@aarise/database";
import { AuthError, requireStaffPermission } from "@aarise/auth";

export async function listAdminOrganizations(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);

  const orgRows = await db.select().from(organizations).orderBy(desc(organizations.createdAt));
  const [advProfs, pubProfs, members, campRows, propRows, auditRows] = await Promise.all([
    db.select().from(advertiserProfiles),
    db.select().from(publisherProfiles),
    db
      .select({
        organizationId: organizationMemberships.organizationId,
        roleKey: organizationMemberships.roleKey,
        email: users.email,
        fullName: users.fullName,
      })
      .from(organizationMemberships)
      .innerJoin(users, eq(organizationMemberships.userId, users.id)),
    db.select({ id: campaigns.id, organizationId: campaigns.organizationId }).from(campaigns),
    db
      .select({ id: publisherProperties.id, organizationId: publisherProperties.organizationId })
      .from(publisherProperties),
    db
      .select({
        organizationId: auditLogs.organizationId,
        latestAt: sql<string | null>`MAX(${auditLogs.createdAt})::text`,
      })
      .from(auditLogs)
      .groupBy(auditLogs.organizationId),
  ]);

  return orgRows.map((o) => {
    const orgMembers = members.filter((m) => m.organizationId === o.id);
    const owner = orgMembers.find((m) => m.roleKey === "owner") ?? orgMembers[0] ?? null;
    const advP = advProfs.find((p) => p.organizationId === o.id);
    const pubP = pubProfs.find((p) => p.organizationId === o.id);
    const verificationStatus = advP?.verificationStatus ?? pubP?.verificationStatus ?? "not_started";
    const latestAudit = auditRows.find((a) => a.organizationId === o.id)?.latestAt ?? null;

    return {
      ...o,
      ownerEmail: owner?.email ?? null,
      ownerName: owner?.fullName ?? null,
      memberCount: orgMembers.length,
      campaignCount: campRows.filter((c) => c.organizationId === o.id).length,
      propertyCount: propRows.filter((p) => p.organizationId === o.id).length,
      verificationStatus,
      latestActivityAt: latestAudit ?? o.updatedAt.toISOString(),
    };
  });
}

export async function getAdminOrganizationDetail(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  organizationId: string,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);

  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);

  if (!org) {
    throw new AuthError("NOT_FOUND", "Organization not found", 404);
  }

  const [
    [advProfile],
    [pubProfile],
    members,
    orgCampaigns,
    orgCreatives,
    orgProperties,
    [wallet],
    earnings,
    logs,
  ] = await Promise.all([
    db
      .select()
      .from(advertiserProfiles)
      .where(eq(advertiserProfiles.organizationId, organizationId))
      .limit(1),
    db
      .select()
      .from(publisherProfiles)
      .where(eq(publisherProfiles.organizationId, organizationId))
      .limit(1),
    db
      .select({
        id: organizationMemberships.id,
        userId: organizationMemberships.userId,
        roleKey: organizationMemberships.roleKey,
        membershipStatus: organizationMemberships.membershipStatus,
        email: users.email,
        fullName: users.fullName,
      })
      .from(organizationMemberships)
      .innerJoin(users, eq(organizationMemberships.userId, users.id))
      .where(eq(organizationMemberships.organizationId, organizationId)),
    db.select().from(campaigns).where(eq(campaigns.organizationId, organizationId)),
    db.select().from(creatives).where(eq(creatives.organizationId, organizationId)),
    db
      .select()
      .from(publisherProperties)
      .where(eq(publisherProperties.organizationId, organizationId)),
    db
      .select()
      .from(advertiserWallets)
      .where(eq(advertiserWallets.organizationId, organizationId))
      .limit(1),
    db
      .select()
      .from(publisherEarnings)
      .where(eq(publisherEarnings.publisherOrgId, organizationId)),
    db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.organizationId, organizationId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(25),
  ]);

  const propIds = orgProperties.map((p) => p.id);
  const orgAdUnits =
    propIds.length > 0
      ? await db.select().from(adUnits).where(inArray(adUnits.propertyId, propIds))
      : [];

  return {
    organization: org,
    advertiserProfile: advProfile ?? null,
    publisherProfile: pubProfile ?? null,
    members,
    campaigns: orgCampaigns,
    creatives: orgCreatives,
    properties: orgProperties,
    adUnits: orgAdUnits,
    wallet: wallet ?? null,
    earningsTotalMinor: earnings.reduce((acc, e) => acc + e.publisherShareMinor, 0),
    auditLogs: logs,
  };
}

export async function listAdminAdvertisements(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);

  const [campRows, orgRows, creativeRows, versionRows, decStats, evStats] = await Promise.all([
    db.select().from(campaigns).orderBy(desc(campaigns.createdAt)),
    db.select().from(organizations),
    db.select().from(creatives),
    db.select().from(creativeVersions),
    db
      .select({
        campaignId: adDecisions.campaignId,
        deliveries: sql<number>`COALESCE(SUM(CASE WHEN ${adDecisions.decision} IN ('filled', 'house_ad') THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(adDecisions)
      .groupBy(adDecisions.campaignId),
    db
      .select({
        campaignId: measurementEvents.campaignId,
        impressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
        clicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(measurementEvents)
      .groupBy(measurementEvents.campaignId),
  ]);

  return campRows.map((c) => {
    const org = orgRows.find((o) => o.id === c.organizationId);
    const campCreatives = creativeRows
      .filter((cr) => cr.campaignId === c.id)
      .map((cr) => {
        const ver = versionRows.find(
          (v) => v.creativeId === cr.id && v.versionNumber === cr.currentVersion,
        );
        return {
          ...cr,
          headline: ver?.headline ?? "",
          destinationUrl: ver?.destinationUrl ?? "",
          assetId: ver?.assetId ?? null,
        };
      });
    const d = decStats.find((x) => x.campaignId === c.id);
    const e = evStats.find((x) => x.campaignId === c.id);

    return {
      ...c,
      advertiserName: org?.displayName ?? c.organizationId,
      creatives: campCreatives,
      deliveries: Number(d?.deliveries ?? 0),
      impressions: Number(e?.impressions ?? 0),
      clicks: Number(e?.clicks ?? 0),
    };
  });
}

export async function listAdminPublishers(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);

  const [orgRows, pubProfs, props, units, decStats, evStats] = await Promise.all([
    db.select().from(organizations).orderBy(desc(organizations.createdAt)),
    db.select().from(publisherProfiles),
    db.select().from(publisherProperties),
    db.select().from(adUnits),
    db
      .select({
        propertyId: adDecisions.propertyId,
        deliveries: sql<number>`COALESCE(SUM(CASE WHEN ${adDecisions.decision} IN ('filled', 'house_ad') THEN 1 ELSE 0 END), 0)::int`,
        lastDeliveryAt: sql<string | null>`MAX(${adDecisions.createdAt})::text`,
      })
      .from(adDecisions)
      .groupBy(adDecisions.propertyId),
    db
      .select({
        propertyId: measurementEvents.propertyId,
        impressions: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'impression' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
        clicks: sql<number>`COALESCE(SUM(CASE WHEN ${measurementEvents.eventType} = 'click' AND (${measurementEvents.ivtStatus} = 'clean' OR (${measurementEvents.isTest} = true AND ${measurementEvents.ivtScore} = 0)) THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(measurementEvents)
      .groupBy(measurementEvents.propertyId),
  ]);

  const pubOrgs = orgRows.filter((o) => o.capabilities.includes("publisher"));

  return pubOrgs.map((o) => {
    const profile = pubProfs.find((p) => p.organizationId === o.id) ?? null;
    const orgProps = props
      .filter((p) => p.organizationId === o.id)
      .map((p) => {
        const pUnits = units.filter((u) => u.propertyId === p.id);
        const d = decStats.find((x) => x.propertyId === p.id);
        const e = evStats.find((x) => x.propertyId === p.id);
        return {
          ...p,
          adUnits: pUnits,
          adUnitCount: pUnits.length,
          approvedAdUnitCount: pUnits.filter((u) => u.approvalStatus === "approved").length,
          deliveries: Number(d?.deliveries ?? 0),
          lastDeliveryAt: d?.lastDeliveryAt ?? null,
          impressions: Number(e?.impressions ?? 0),
          clicks: Number(e?.clicks ?? 0),
        };
      });

    return {
      organization: o,
      profile,
      properties: orgProps,
      totalAdUnits: orgProps.reduce((acc, p) => acc + p.adUnitCount, 0),
      totalDeliveries: orgProps.reduce((acc, p) => acc + p.deliveries, 0),
      totalImpressions: orgProps.reduce((acc, p) => acc + p.impressions, 0),
      totalClicks: orgProps.reduce((acc, p) => acc + p.clicks, 0),
    };
  });
}

export async function updateAdminIwinAdUnit(
  db: Database,
  adUnitId: string,
  staffUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  updates: {
    isActive?: boolean;
    testModeEnabled?: boolean;
    supportedFormats?: CreativeFormat[];
    label?: "Sponsored" | "Advertisement";
  },
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_PUBLISHER, mfaVerified);

  const [existing] = await db
    .select()
    .from(adUnits)
    .where(eq(adUnits.id, adUnitId))
    .limit(1);

  if (!existing) {
    throw new AuthError("AD_UNIT_NOT_FOUND", "Ad unit not found", 404);
  }

  const [updated] = await db
    .update(adUnits)
    .set({
      ...(typeof updates.isActive === "boolean" ? { isActive: updates.isActive } : {}),
      ...(typeof updates.testModeEnabled === "boolean"
        ? { testModeEnabled: updates.testModeEnabled }
        : {}),
      ...(updates.supportedFormats && updates.supportedFormats.length > 0
        ? { supportedFormats: updates.supportedFormats }
        : {}),
      ...(updates.label ? { label: updates.label } : {}),
      updatedAt: new Date(),
    })
    .where(eq(adUnits.id, adUnitId))
    .returning();

  await db.insert(auditLogs).values({
    actorUserId: staffUserId,
    organizationId: existing.organizationId,
    action: "admin.iwin_ad_unit.updated",
    targetType: "ad_unit",
    targetId: adUnitId,
    requestId: `admin-unit-${Date.now()}`,
    metadata: { updates },
  });

  return updated;
}

export async function listAdminActivities(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  limit = 100,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);

  const [decisions, events, orgRows, propRows, unitRows, campRows, crRows] = await Promise.all([
    db.select().from(adDecisions).orderBy(desc(adDecisions.createdAt)).limit(limit),
    db.select().from(measurementEvents).orderBy(desc(measurementEvents.receivedAt)).limit(limit),
    db.select({ id: organizations.id, displayName: organizations.displayName }).from(organizations),
    db
      .select({ id: publisherProperties.id, displayName: publisherProperties.displayName })
      .from(publisherProperties),
    db.select({ id: adUnits.id, name: adUnits.name }).from(adUnits),
    db.select({ id: campaigns.id, name: campaigns.name }).from(campaigns),
    db.select({ id: creatives.id, name: creatives.name }).from(creatives),
  ]);

  const orgMap = new Map(orgRows.map((o) => [o.id, o.displayName]));
  const propMap = new Map(propRows.map((p) => [p.id, p.displayName]));
  const unitMap = new Map(unitRows.map((u) => [u.id, u.name]));
  const campMap = new Map(campRows.map((c) => [c.id, c.name]));
  const crMap = new Map(crRows.map((c) => [c.id, c.name]));

  return {
    decisions: decisions.map((d) => ({
      ...d,
      publisherName: orgMap.get(d.publisherOrgId) ?? d.publisherOrgId,
      propertyName: propMap.get(d.propertyId) ?? d.propertyId,
      adUnitName: unitMap.get(d.adUnitId) ?? d.adUnitId,
      campaignName: d.campaignId ? (campMap.get(d.campaignId) ?? d.campaignId) : null,
      creativeName: d.creativeId ? (crMap.get(d.creativeId) ?? d.creativeId) : null,
    })),
    events: events.map((e) => ({
      ...e,
      publisherName: orgMap.get(e.publisherOrgId) ?? e.publisherOrgId,
      propertyName: propMap.get(e.propertyId) ?? e.propertyId,
      adUnitName: unitMap.get(e.adUnitId) ?? e.adUnitId,
      campaignName: e.campaignId ? (campMap.get(e.campaignId) ?? e.campaignId) : null,
      creativeName: e.creativeId ? (crMap.get(e.creativeId) ?? e.creativeId) : null,
    })),
  };
}
