import crypto from "node:crypto";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import {
  PROHIBITED_PLACEMENT_CONTEXTS,
  type CreativeFormat,
  type DeliveryRequest,
  type DeliveryResponse,
  type PricingModel,
} from "@aarise/contracts";
import {
  adDecisions,
  adUnitRestrictions,
  adUnits,
  advertiserProfiles,
  campaigns,
  creatives,
  creativeVersions,
  deliveryPacingCounters,
  frequencyCapCounters,
  houseAds,
  marketEnablement,
  organizations,
  propertyRestrictions,
  publisherProfiles,
  publisherProperties,
  type Database,
} from "@aarise/database";
import {
  RulesBasedAdSelector,
  type AdSelector,
  type EligibleCandidate,
  type HybridRankingWeights,
} from "./selector";
import { signDeliveryToken, type SigningKeyRing } from "./tokens";

export type EligibilityReasonCode =
  | "OK"
  | "DUPLICATE_NONCE"
  | "PROHIBITED_PLACEMENT_CONTEXT"
  | "REQUEST_TIMESTAMP_SKEW"
  | "PUBLISHER_ORG_INELIGIBLE"
  | "PROPERTY_NOT_VERIFIED_OR_APPROVED"
  | "PROPERTY_SUSPENDED_OR_INACTIVE"
  | "AD_UNIT_INELIGIBLE"
  | "MARKET_OR_CURRENCY_DISABLED"
  | "NO_ELIGIBLE_CAMPAIGN"
  | "HOUSE_AD_FALLBACK";

export interface DeliveryEngineOptions {
  keyRing: SigningKeyRing;
  frequencySalt: string;
  selector?: AdSelector;
  rankingWeights?: HybridRankingWeights;
  defaultDailyDeliveryCap?: number;
  defaultFrequencyCapDaily?: number;
  tokenTtlSeconds?: number;
}

const MAX_TIMESTAMP_SKEW_MS = 5 * 60 * 1000; // 5 minutes

function utcDateBucket(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function noFillResponse(
  deliveryId: string,
  reasonCategory: string,
): DeliveryResponse {
  return {
    decision: "no_fill",
    deliveryId,
    reasonCategory,
    cacheControl: "no-store, max-age=0",
  };
}

export async function decideAd(
  db: Database,
  req: DeliveryRequest,
  options: DeliveryEngineOptions,
): Promise<DeliveryResponse> {
  const startedMs = Date.now();
  const now = new Date();
  const bucketDate = utcDateBucket(now);
  const deliveryId = crypto.randomUUID();
  const selector = options.selector ?? new RulesBasedAdSelector();
  const dailyCap = options.defaultDailyDeliveryCap ?? 1000;
  const freqCap = options.defaultFrequencyCapDaily ?? 5;
  const tokenTtl = options.tokenTtlSeconds ?? 300; // 5 minutes

  async function recordAndReturnNoFill(
    reasonCode: EligibilityReasonCode,
    reasonCategory: string,
  ): Promise<DeliveryResponse> {
    const latencyMs = Date.now() - startedMs;
    await db
      .insert(adDecisions)
      .values({
        deliveryId,
        requestNonce: req.requestNonce,
        publisherOrgId: req.publisherId,
        propertyId: req.propertyId,
        adUnitId: req.adUnitId,
        decision: "no_fill",
        reasonCode,
        isTest: req.testMode,
        isHouseAd: false,
        countryCode: req.countryCode,
        deviceClass: req.deviceClass,
        latencyMs,
      })
      .onConflictDoNothing();
    return noFillResponse(deliveryId, reasonCategory);
  }

  // =========================================================================
  // Step 1: Request & Authentication / Context Validity
  // =========================================================================
  if (PROHIBITED_PLACEMENT_CONTEXTS.includes(req.placementContext)) {
    return recordAndReturnNoFill("PROHIBITED_PLACEMENT_CONTEXT", "PROHIBITED_CONTEXT");
  }

  const reqTime = new Date(req.requestTimestamp).getTime();
  if (Number.isNaN(reqTime) || Math.abs(now.getTime() - reqTime) > MAX_TIMESTAMP_SKEW_MS) {
    return recordAndReturnNoFill("REQUEST_TIMESTAMP_SKEW", "INVALID_REQUEST");
  }

  const existingNonce = await db
    .select({ deliveryId: adDecisions.deliveryId })
    .from(adDecisions)
    .where(
      and(
        eq(adDecisions.adUnitId, req.adUnitId),
        eq(adDecisions.requestNonce, req.requestNonce),
      ),
    )
    .limit(1);

  if (existingNonce.length > 0) {
    return noFillResponse(existingNonce[0]!.deliveryId, "DUPLICATE_REQUEST");
  }

  // =========================================================================
  // Step 2: Publisher Organization Eligibility
  // =========================================================================
  const [pubOrg] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, req.publisherId))
    .limit(1);

  if (
    !pubOrg ||
    pubOrg.status !== "active" ||
    !pubOrg.capabilities.includes("publisher")
  ) {
    return recordAndReturnNoFill("PUBLISHER_ORG_INELIGIBLE", "INVENTORY_INELIGIBLE");
  }

  const [pubProfile] = await db
    .select()
    .from(publisherProfiles)
    .where(eq(publisherProfiles.organizationId, pubOrg.id))
    .limit(1);

  if (!pubProfile || pubProfile.verificationStatus !== "approved") {
    return recordAndReturnNoFill("PUBLISHER_ORG_INELIGIBLE", "INVENTORY_INELIGIBLE");
  }

  // =========================================================================
  // Step 3 & 4: Property Ownership Verification, Approval & Active Status
  // =========================================================================
  const [property] = await db
    .select()
    .from(publisherProperties)
    .where(
      and(
        eq(publisherProperties.id, req.propertyId),
        eq(publisherProperties.organizationId, req.publisherId),
      ),
    )
    .limit(1);

  if (
    !property ||
    property.ownershipVerificationStatus !== "verified" ||
    property.approvalStatus !== "approved"
  ) {
    return recordAndReturnNoFill("PROPERTY_NOT_VERIFIED_OR_APPROVED", "INVENTORY_INELIGIBLE");
  }

  if (!property.isActive) {
    return recordAndReturnNoFill("PROPERTY_SUSPENDED_OR_INACTIVE", "INVENTORY_INELIGIBLE");
  }

  // =========================================================================
  // Step 5: Ad Unit Eligibility & Test Mode
  // =========================================================================
  const [unit] = await db
    .select()
    .from(adUnits)
    .where(
      and(
        eq(adUnits.id, req.adUnitId),
        eq(adUnits.propertyId, req.propertyId),
        eq(adUnits.organizationId, req.publisherId),
      ),
    )
    .limit(1);

  if (!unit || unit.approvalStatus !== "approved" || !unit.isActive) {
    return recordAndReturnNoFill("AD_UNIT_INELIGIBLE", "INVENTORY_INELIGIBLE");
  }

  // =========================================================================
  // Step 6: Market & Currency Enablement
  // =========================================================================
  const [market] = await db
    .select()
    .from(marketEnablement)
    .where(eq(marketEnablement.countryCode, req.countryCode))
    .limit(1);

  if (!market || !market.isEnabled || !market.deliveryAllowed) {
    return recordAndReturnNoFill("MARKET_OR_CURRENCY_DISABLED", "MARKET_DISABLED");
  }

  // Load Publisher Restrictions (Step 12 pre-fetch)
  const [[propRestr], [unitRestr]] = await Promise.all([
    db
      .select()
      .from(propertyRestrictions)
      .where(eq(propertyRestrictions.propertyId, property.id))
      .limit(1),
    db
      .select()
      .from(adUnitRestrictions)
      .where(eq(adUnitRestrictions.adUnitId, unit.id))
      .limit(1),
  ]);

  const blockedCategories = new Set<string>([
    ...(propRestr?.blockedCategories ?? []),
    ...(unitRestr?.blockedCategories ?? []),
  ]);
  const blockedAdvertisers = new Set<string>([
    ...(propRestr?.blockedAdvertiserOrgIds ?? []),
    ...(unitRestr?.blockedAdvertiserOrgIds ?? []),
  ]);

  if (blockedCategories.has(req.contextCategory)) {
    return recordAndReturnNoFill("NO_ELIGIBLE_CAMPAIGN", "PUBLISHER_BLOCKED_CATEGORY");
  }

  const allowedFormats = new Set<CreativeFormat>(
    unit.supportedFormats.filter(
      (f) =>
        req.supportedFormats.includes(f) &&
        (!propRestr || propRestr.allowedFormats.includes(f)) &&
        (!unitRestr || unitRestr.allowedFormats.includes(f)),
    ),
  );

  // =========================================================================
  // Steps 7–12: Candidate Campaign & Creative Retrieval + Filtering
  // =========================================================================
  const eligibleCampaignRows = await db
    .select({
      campaign: campaigns,
      advProfileStatus: advertiserProfiles.verificationStatus,
      advDisplayName: advertiserProfiles.displayName,
      advOrgStatus: organizations.status,
    })
    .from(campaigns)
    .innerJoin(organizations, eq(campaigns.organizationId, organizations.id))
    .innerJoin(
      advertiserProfiles,
      eq(campaigns.organizationId, advertiserProfiles.organizationId),
    )
    .where(
      and(
        eq(campaigns.approvalStatus, "approved"),
        eq(campaigns.emergencyPauseStatus, "none"),
        inArray(campaigns.activationStatus, ["active", "inactive"]),
      ),
    );

  const frequencyKeyHash = req.frequencyKey
    ? crypto
        .createHmac("sha256", options.frequencySalt)
        .update(req.frequencyKey)
        .digest("hex")
    : null;

  const reqCategoryLower = req.contextCategory.trim().toLowerCase();
  const reqTopicsLower = new Set(
    (req.contextTopics ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
  );

  const candidates: EligibleCandidate[] = [];

  for (const row of eligibleCampaignRows) {
    const c = row.campaign;

    // Step 7: Advertiser verification & org active
    if (row.advOrgStatus !== "active" || row.advProfileStatus !== "approved") continue;

    // Step 8: Campaign approval & activation (must not be paused/archived)
    if (c.activationStatus === "paused" || c.activationStatus === "archived") continue;

    // Step 6 (currency): Campaign currency must be enabled in target market
    if (!market.supportedCurrencies.includes(c.currency)) continue;

    // Step 10: Funding & Budget Eligibility
    // Unfunded campaigns NEVER enter normal paid delivery.
    // Sandbox-funded fixtures are allowed ONLY when explicitly funded for sandbox testing.
    const isFunded =
      c.fundingStatus === "funded" || (req.testMode && c.fundingStatus === "sandbox_funded");
    if (!isFunded) continue;

    // Step 11: Schedule check
    if (now < c.startAt || now > c.endAt) continue;

    // Step 12: Publisher advertiser block, targeting match & contextual exclusions
    if (blockedAdvertisers.has(c.organizationId)) continue;
    if (!c.targeting.countries.includes(req.countryCode)) continue;
    if (!c.targeting.languages.includes(req.language)) continue;
    if (!c.targeting.devices.includes(req.deviceClass)) continue;

    const excluded = (c.targeting.excludedTopics ?? []).map((t) => t.trim().toLowerCase());
    if (
      excluded.some((t) => t === reqCategoryLower || reqTopicsLower.has(t))
    ) {
      continue;
    }

    // Step 11: Frequency cap check (when privacy-safe key provided)
    if (frequencyKeyHash) {
      const [freqRow] = await db
        .select({ count: frequencyCapCounters.impressionCount })
        .from(frequencyCapCounters)
        .where(
          and(
            eq(frequencyCapCounters.campaignId, c.id),
            eq(frequencyCapCounters.frequencyKeyHash, frequencyKeyHash),
            eq(frequencyCapCounters.bucketDate, bucketDate),
          ),
        )
        .limit(1);
      if (freqRow && freqRow.count >= freqCap) continue;
    }

    // Step 9: Approved creative matching allowed formats
    const creativeRows = await db
      .select({
        creative: creatives,
        version: creativeVersions,
      })
      .from(creatives)
      .innerJoin(
        creativeVersions,
        and(
          eq(creativeVersions.creativeId, creatives.id),
          eq(creativeVersions.versionNumber, creatives.currentVersion),
        ),
      )
      .where(and(eq(creatives.campaignId, c.id), eq(creatives.approvalStatus, "approved")));

    const matchingCreative = creativeRows.find((cr) =>
      allowedFormats.has(cr.creative.format as CreativeFormat),
    );
    if (!matchingCreative) continue;

    candidates.push({
      campaignId: c.id,
      advertiserOrgId: c.organizationId,
      advertiserDisplayName: row.advDisplayName,
      pricingModel: c.pricingModel as PricingModel,
      fixedPlacementRef: c.fixedPlacementRef,
      unitPriceMinor: c.unitPriceMinor,
      totalBudgetMinor: c.totalBudgetMinor,
      dailyBudgetMinor: c.dailyBudgetMinor,
      creativeId: matchingCreative.creative.id,
      creativeVersion: matchingCreative.creative.currentVersion,
      format: matchingCreative.creative.format as CreativeFormat,
      headline: matchingCreative.version.headline,
      body: matchingCreative.version.body,
      ctaText: matchingCreative.version.ctaText,
      destinationUrl: matchingCreative.version.destinationUrl,
      assetId: matchingCreative.version.assetId,
      contextualCategories: c.targeting.contextualCategories ?? [],
      contextualTopics: c.targeting.contextualTopics ?? [],
      excludedTopics: c.targeting.excludedTopics ?? [],
    });
  }

  const startOfUtcDay = new Date(`${bucketDate}T00:00:00.000Z`);

  // Load persisted daily pacing counts (campaign-level) and cohort counts (CPC vs CPM)
  const [pacingRows, cohortRows] =
    candidates.length > 0
      ? await Promise.all([
          db
            .select({
              campaignId: deliveryPacingCounters.campaignId,
              deliveriesCount: deliveryPacingCounters.deliveriesCount,
            })
            .from(deliveryPacingCounters)
            .where(
              and(
                eq(deliveryPacingCounters.bucketDate, bucketDate),
                inArray(
                  deliveryPacingCounters.campaignId,
                  candidates.map((c) => c.campaignId),
                ),
              ),
            ),
          db
            .select({
              pricingModel: campaigns.pricingModel,
              deliveriesCount: sql<number>`count(*)::int`,
            })
            .from(adDecisions)
            .innerJoin(campaigns, eq(adDecisions.campaignId, campaigns.id))
            .where(
              and(
                eq(adDecisions.adUnitId, unit.id),
                inArray(adDecisions.decision, ["filled", "house_ad"]),
                gte(adDecisions.createdAt, startOfUtcDay),
              ),
            )
            .groupBy(campaigns.pricingModel),
        ])
      : [[], []];

  const deliveriesTodayByCampaign = new Map<string, number>();
  for (const pr of pacingRows) {
    deliveriesTodayByCampaign.set(pr.campaignId, pr.deliveriesCount);
  }

  const cohortDeliveriesToday: Partial<Record<PricingModel, number>> = {};
  for (const cr of cohortRows) {
    cohortDeliveriesToday[cr.pricingModel as PricingModel] = Number(cr.deliveriesCount ?? 0);
  }

  const uncappedCandidates = candidates
    .map((c) => ({
      ...c,
      deliveriesToday: deliveriesTodayByCampaign.get(c.campaignId) ?? 0,
    }))
    .filter((c) => c.deliveriesToday < dailyCap);

  const selectionContext = {
    adUnitId: unit.id,
    placementType: unit.placementType,
    contextCategory: req.contextCategory,
    contextTopics: req.contextTopics,
    cohortDeliveriesToday,
    ...(options.rankingWeights ? { weights: options.rankingWeights } : {}),
    tieBreakerSeed: req.requestNonce,
  };

  const rankedCandidates = selector.rankCandidates
    ? selector.rankCandidates(uncappedCandidates, selectionContext)
    : (() => {
        const single = selector.select(uncappedCandidates, selectionContext);
        return single ? [single] : [];
      })();

  for (const selected of rankedCandidates) {
    // Concurrency-safe atomic pacing & frequency reservation inside transaction
    const reserved = await db.transaction(async (tx) => {
      await tx
        .insert(deliveryPacingCounters)
        .values({
          campaignId: selected.campaignId,
          bucketDate,
          deliveriesCount: 0,
          estimatedReservedMinor: 0,
        })
        .onConflictDoNothing();

      const updatedPacing = await tx
        .update(deliveryPacingCounters)
        .set({
          deliveriesCount: sql`${deliveryPacingCounters.deliveriesCount} + 1`,
          updatedAt: now,
        })
        .where(
          and(
            eq(deliveryPacingCounters.campaignId, selected.campaignId),
            eq(deliveryPacingCounters.bucketDate, bucketDate),
            sql`${deliveryPacingCounters.deliveriesCount} < ${dailyCap}`,
          ),
        )
        .returning({ id: deliveryPacingCounters.id });

      if (updatedPacing.length === 0) {
        return false;
      }

      if (frequencyKeyHash) {
        await tx
          .insert(frequencyCapCounters)
          .values({
            campaignId: selected.campaignId,
            frequencyKeyHash,
            bucketDate,
            impressionCount: 1,
          })
          .onConflictDoUpdate({
            target: [
              frequencyCapCounters.campaignId,
              frequencyCapCounters.frequencyKeyHash,
              frequencyCapCounters.bucketDate,
            ],
            set: {
              impressionCount: sql`${frequencyCapCounters.impressionCount} + 1`,
              updatedAt: now,
            },
          });
      }

      const latencyMs = Date.now() - startedMs;
      await tx.insert(adDecisions).values({
        deliveryId,
        requestNonce: req.requestNonce,
        publisherOrgId: req.publisherId,
        propertyId: req.propertyId,
        adUnitId: req.adUnitId,
        campaignId: selected.campaignId,
        creativeId: selected.creativeId,
        creativeVersion: selected.creativeVersion,
        decision: "filled",
        reasonCode: "OK",
        isTest: req.testMode,
        isHouseAd: false,
        countryCode: req.countryCode,
        deviceClass: req.deviceClass,
        latencyMs,
      });

      return true;
    });

    if (reserved) {
      const iat = Math.floor(now.getTime() / 1000);
      const exp = iat + tokenTtl;
      const deliveryToken = signDeliveryToken(
        {
          deliveryId,
          publisherId: req.publisherId,
          propertyId: req.propertyId,
          adUnitId: req.adUnitId,
          campaignId: selected.campaignId,
          creativeId: selected.creativeId,
          isTest: req.testMode,
          isHouseAd: false,
          requestNonce: req.requestNonce,
          iat,
          exp,
        },
        options.keyRing,
      );

      return {
        decision: "filled",
        deliveryId,
        ad: {
          campaignId: selected.campaignId,
          creativeId: selected.creativeId,
          creativeVersion: selected.creativeVersion,
          format: selected.format,
          label: unit.label as "Sponsored" | "Advertisement",
          headline: selected.headline,
          body: selected.body,
          ctaText: selected.ctaText,
          destinationUrl: selected.destinationUrl,
          assetId: selected.assetId,
          ...(selected.assetId ? { assetUrl: `/api/v1/public/assets/${selected.assetId}` } : {}),
          ...(selected.advertiserDisplayName
            ? { advertiserDisplayName: selected.advertiserDisplayName }
            : {}),
          isTest: req.testMode,
          isHouseAd: false,
        },
        deliveryToken,
        expiresAt: new Date(exp * 1000).toISOString(),
        cacheControl: "no-store, max-age=0",
      };
    }
  }

  // =========================================================================
  // Fallback: Explicitly Configured Approved House Ad (if any)
  // =========================================================================
  const activeHouseAds = await db
    .select()
    .from(houseAds)
    .where(and(eq(houseAds.approvalStatus, "approved"), eq(houseAds.isActive, true)));

  const houseMatch = activeHouseAds.find(
    (h) =>
      h.countryCodes.includes(req.countryCode) &&
      h.placementTypes.includes(unit.placementType) &&
      allowedFormats.has(h.format as CreativeFormat),
  );

  if (houseMatch) {
    const latencyMs = Date.now() - startedMs;
    await db.insert(adDecisions).values({
      deliveryId,
      requestNonce: req.requestNonce,
      publisherOrgId: req.publisherId,
      propertyId: req.propertyId,
      adUnitId: req.adUnitId,
      decision: "house_ad",
      reasonCode: "HOUSE_AD_FALLBACK",
      isTest: req.testMode,
      isHouseAd: true,
      countryCode: req.countryCode,
      deviceClass: req.deviceClass,
      latencyMs,
    });

    const iat = Math.floor(now.getTime() / 1000);
    const exp = iat + tokenTtl;
    const deliveryToken = signDeliveryToken(
      {
        deliveryId,
        publisherId: req.publisherId,
        propertyId: req.propertyId,
        adUnitId: req.adUnitId,
        campaignId: null,
        creativeId: houseMatch.id,
        isTest: req.testMode,
        isHouseAd: true,
        requestNonce: req.requestNonce,
        iat,
        exp,
      },
      options.keyRing,
    );

    return {
      decision: "house_ad",
      deliveryId,
      ad: {
        campaignId: null,
        creativeId: houseMatch.id,
        creativeVersion: 1,
        format: houseMatch.format as CreativeFormat,
        label: unit.label as "Sponsored" | "Advertisement",
        headline: houseMatch.headline,
        body: houseMatch.body,
        ctaText: houseMatch.ctaText,
        destinationUrl: houseMatch.destinationUrl,
        assetId: null,
        isTest: req.testMode,
        isHouseAd: true,
      },
      deliveryToken,
      expiresAt: new Date(exp * 1000).toISOString(),
      cacheControl: "no-store, max-age=0",
    };
  }

  return recordAndReturnNoFill("NO_ELIGIBLE_CAMPAIGN", "NO_ELIGIBLE_CAMPAIGN");
}
