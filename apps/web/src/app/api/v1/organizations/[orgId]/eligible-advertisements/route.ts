import { and, desc, eq, inArray } from "drizzle-orm";
import { loadConfig } from "@aarise/config";
import { PERMISSIONS, UuidSchema, type CreativeFormat } from "@aarise/contracts";
import { getOrgMembership, requireOrgPermission } from "@aarise/auth";
import {
  adUnitRestrictions,
  adUnits,
  advertiserProfiles,
  campaigns,
  creatives,
  creativeVersions,
  marketEnablement,
  organizations,
  propertyRestrictions,
  publisherProfiles,
  publisherProperties,
} from "@aarise/database";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    UuidSchema.parse(orgId);
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const membership = await getOrgMembership(db, orgId, auth.user.id);
    requireOrgPermission(membership, PERMISSIONS.PUBLISHER_REPORTS_READ);

    const now = new Date();
    const [
      [pubProfile],
      props,
      propRestrs,
      markets,
      allCreatives,
      allVersions,
      allCampaigns,
      allAdvProfiles,
      allOrgs,
    ] = await Promise.all([
      db.select().from(publisherProfiles).where(eq(publisherProfiles.organizationId, orgId)).limit(1),
      db.select().from(publisherProperties).where(eq(publisherProperties.organizationId, orgId)),
      db.select().from(propertyRestrictions).where(eq(propertyRestrictions.organizationId, orgId)),
      db.select().from(marketEnablement).where(eq(marketEnablement.isEnabled, true)),
      db.select().from(creatives).orderBy(desc(creatives.createdAt)),
      db.select().from(creativeVersions),
      db.select().from(campaigns),
      db.select().from(advertiserProfiles),
      db.select({ id: organizations.id, displayName: organizations.displayName, status: organizations.status }).from(organizations),
    ]);

    const propIds = props.map((p) => p.id);
    const units =
      propIds.length > 0
        ? await db.select().from(adUnits).where(inArray(adUnits.propertyId, propIds))
        : [];
    const unitIds = units.map((u) => u.id);
    const unitRestrs =
      unitIds.length > 0
        ? await db.select().from(adUnitRestrictions).where(inArray(adUnitRestrictions.adUnitId, unitIds))
        : [];

    const enabledCurrencies = new Set(markets.flatMap((m) => m.supportedCurrencies));
    const enabledCountries = new Set(markets.map((m) => m.countryCode));

    const approvedActiveProps = props.filter(
      (p) =>
        p.ownershipVerificationStatus === "verified" &&
        p.approvalStatus === "approved" &&
        p.isActive,
    );

    const items = allCreatives.map((cr) => {
      const ver = allVersions.find(
        (v) => v.creativeId === cr.id && v.versionNumber === cr.currentVersion,
      );
      const camp = allCampaigns.find((c) => c.id === cr.campaignId);
      const advOrg = camp ? allOrgs.find((o) => o.id === camp.organizationId) : null;
      const advProf = camp ? allAdvProfiles.find((p) => p.organizationId === camp.organizationId) : null;

      const reasons: string[] = [];

      if (!pubProfile || pubProfile.verificationStatus !== "approved") {
        reasons.push("Publisher profile is not approved");
      }
      if (approvedActiveProps.length === 0) {
        reasons.push("No verified & approved active publisher property");
      }
      if (cr.approvalStatus !== "approved") {
        reasons.push(`Creative status is ${cr.approvalStatus}`);
      }
      if (!camp) {
        reasons.push("Parent campaign missing");
      } else {
        if (camp.approvalStatus !== "approved") reasons.push(`Campaign is ${camp.approvalStatus}`);
        if (camp.activationStatus !== "active") reasons.push(`Campaign is ${camp.activationStatus}`);
        if (camp.emergencyPauseStatus !== "none") reasons.push("Campaign is emergency paused");
        if (camp.fundingStatus !== "funded" && camp.fundingStatus !== "sandbox_funded") {
          reasons.push(`Campaign funding is ${camp.fundingStatus}`);
        }
        if (now < camp.startAt || now > camp.endAt) reasons.push("Outside campaign schedule window");
        if (!enabledCurrencies.has(camp.currency)) reasons.push(`Currency ${camp.currency} disabled`);
        if (!camp.targeting.countries.some((c) => enabledCountries.has(c))) {
          reasons.push("Target market disabled");
        }
      }
      if (!advOrg || advOrg.status !== "active" || !advProf || advProf.verificationStatus !== "approved") {
        reasons.push("Advertiser is not verified/active");
      }

      const matchingPlacements: Array<{
        propertyId: string;
        propertyName: string;
        adUnitId: string;
        adUnitName: string;
        placementType: string;
        width: number;
        height: number;
      }> = [];

      for (const prop of approvedActiveProps) {
        const pRestr = propRestrs.find((r) => r.propertyId === prop.id);
        if (pRestr && camp && pRestr.blockedAdvertiserOrgIds.includes(camp.organizationId)) {
          continue;
        }
        if (pRestr && !pRestr.allowedFormats.includes(cr.format as CreativeFormat)) {
          continue;
        }
        const propUnits = units.filter(
          (u) =>
            u.propertyId === prop.id &&
            u.approvalStatus === "approved" &&
            u.isActive &&
            u.supportedFormats.includes(cr.format as CreativeFormat),
        );
        for (const u of propUnits) {
          const uRestr = unitRestrs.find((r) => r.adUnitId === u.id);
          if (uRestr && !uRestr.allowedFormats.includes(cr.format as CreativeFormat)) continue;
          matchingPlacements.push({
            propertyId: prop.id,
            propertyName: prop.displayName,
            adUnitId: u.id,
            adUnitName: u.name,
            placementType: u.placementType,
            width: u.width,
            height: u.height,
          });
        }
      }

      if (matchingPlacements.length === 0) {
        reasons.push(`No approved active ad unit supports ${cr.format}`);
      }

      const eligible = reasons.length === 0;
      const assetId = cr.approvalStatus === "approved" ? (ver?.assetId ?? null) : null;

      return {
        creativeId: cr.id,
        creativeName: cr.name,
        format: cr.format,
        creativeApprovalStatus: cr.approvalStatus,
        headline: ver?.headline ?? "",
        body: ver?.body ?? "",
        ctaText: ver?.ctaText ?? "",
        destinationUrl: ver?.destinationUrl ?? "",
        assetId,
        assetUrl: assetId ? `/api/v1/public/assets/${assetId}` : null,
        campaignId: camp?.id ?? null,
        campaignName: camp?.name ?? "Unknown Campaign",
        campaignApprovalStatus: camp?.approvalStatus ?? "unknown",
        campaignActivationStatus: camp?.activationStatus ?? "unknown",
        pricingModel: camp?.pricingModel ?? "unknown",
        advertiserName: advOrg?.displayName ?? "Advertiser",
        eligible,
        ineligibleReasons: reasons,
        matchingPlacements,
      };
    });

    return jsonSuccess({ advertisements: items }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
