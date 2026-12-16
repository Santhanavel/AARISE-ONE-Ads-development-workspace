import { and, desc, eq } from "drizzle-orm";
import {
  CreateCampaignSchema,
  PERMISSIONS,
  type CreateCampaignRequest,
  type UpdateCampaignRequest,
} from "@aarise/contracts";
import {
  auditLogs,
  campaignBudgetHistory,
  campaigns,
  campaignVersions,
  creatives,
  moderationReviews,
  type Database,
} from "@aarise/database";
import {
  AuthError,
  getOrgMembership,
  requireOrgPermission,
  type RequestContext,
} from "@aarise/auth";
import { assertAdvertiserOrgAndMarket } from "./profile";

export async function listCampaigns(db: Database, organizationId: string, userId: string) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  return db
    .select()
    .from(campaigns)
    .where(eq(campaigns.organizationId, organizationId))
    .orderBy(desc(campaigns.createdAt));
}

export async function getCampaignDetail(
  db: Database,
  organizationId: string,
  campaignId: string,
  userId: string,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  const [campaign] = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)))
    .limit(1);

  if (!campaign) {
    throw new AuthError("NOT_FOUND", "Campaign not found", 404);
  }

  const [versions, budgetHistory, reviews, campaignCreatives] = await Promise.all([
    db
      .select()
      .from(campaignVersions)
      .where(
        and(
          eq(campaignVersions.campaignId, campaignId),
          eq(campaignVersions.organizationId, organizationId),
        ),
      )
      .orderBy(desc(campaignVersions.versionNumber)),
    db
      .select()
      .from(campaignBudgetHistory)
      .where(
        and(
          eq(campaignBudgetHistory.campaignId, campaignId),
          eq(campaignBudgetHistory.organizationId, organizationId),
        ),
      )
      .orderBy(desc(campaignBudgetHistory.createdAt)),
    db
      .select()
      .from(moderationReviews)
      .where(
        and(
          eq(moderationReviews.entityType, "campaign"),
          eq(moderationReviews.entityId, campaignId),
          eq(moderationReviews.organizationId, organizationId),
        ),
      )
      .orderBy(desc(moderationReviews.createdAt)),
    db
      .select()
      .from(creatives)
      .where(
        and(
          eq(creatives.campaignId, campaignId),
          eq(creatives.organizationId, organizationId),
        ),
      ),
  ]);

  return { campaign, versions, budgetHistory, reviews, creatives: campaignCreatives };
}

export async function createCampaign(
  db: Database,
  organizationId: string,
  userId: string,
  input: CreateCampaignRequest,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE);

  await assertAdvertiserOrgAndMarket(db, organizationId, undefined, input.currency);

  return db.transaction(async (tx) => {
    const [campaign] = await tx
      .insert(campaigns)
      .values({
        organizationId,
        name: input.name,
        objective: input.objective,
        pricingModel: input.pricingModel,
        currency: input.currency,
        unitPriceMinor: input.unitPriceMinor,
        totalBudgetMinor: input.totalBudgetMinor,
        dailyBudgetMinor: input.dailyBudgetMinor ?? null,
        fixedPlacementRef: input.fixedPlacementRef ?? null,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        timezone: input.timezone,
        targeting: input.targeting,
        approvalStatus: "draft",
        fundingStatus: "unfunded",
        activationStatus: "inactive",
        emergencyPauseStatus: "none",
        currentVersion: 1,
        createdBy: userId,
      })
      .returning();

    if (!campaign) throw new Error("Failed to create campaign");

    await tx.insert(campaignVersions).values({
      campaignId: campaign.id,
      organizationId,
      versionNumber: 1,
      snapshot: input as unknown as Record<string, unknown>,
      approvalStatus: "draft",
      createdBy: userId,
    });

    await tx.insert(campaignBudgetHistory).values({
      campaignId: campaign.id,
      organizationId,
      previousTotalMinor: null,
      newTotalMinor: campaign.totalBudgetMinor,
      previousDailyMinor: null,
      newDailyMinor: campaign.dailyBudgetMinor,
      currency: campaign.currency,
      changedBy: userId,
      reason: "Initial campaign budget configuration",
    });

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "campaign.created",
      targetType: "campaign",
      targetId: campaign.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        pricingModel: campaign.pricingModel,
        currency: campaign.currency,
        totalBudgetMinor: campaign.totalBudgetMinor,
      },
    });

    return campaign;
  });
}

export async function updateCampaign(
  db: Database,
  organizationId: string,
  campaignId: string,
  userId: string,
  input: UpdateCampaignRequest,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE);

  const [existing] = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AuthError("NOT_FOUND", "Campaign not found", 404);
  }
  if (existing.activationStatus === "archived") {
    throw new AuthError("INVALID_STATE", "Archived campaigns cannot be edited", 409);
  }

  const merged = CreateCampaignSchema.parse({
    name: input.name ?? existing.name,
    objective: input.objective ?? existing.objective,
    pricingModel: input.pricingModel ?? existing.pricingModel,
    currency: input.currency ?? existing.currency,
    unitPriceMinor: input.unitPriceMinor ?? existing.unitPriceMinor,
    totalBudgetMinor: input.totalBudgetMinor ?? existing.totalBudgetMinor,
    dailyBudgetMinor:
      input.dailyBudgetMinor !== undefined ? input.dailyBudgetMinor : existing.dailyBudgetMinor,
    fixedPlacementRef:
      input.fixedPlacementRef !== undefined
        ? input.fixedPlacementRef
        : existing.fixedPlacementRef,
    startAt: input.startAt ?? existing.startAt.toISOString(),
    endAt: input.endAt ?? existing.endAt.toISOString(),
    timezone: input.timezone ?? existing.timezone,
    targeting: input.targeting ?? existing.targeting,
  });

  await assertAdvertiserOrgAndMarket(db, organizationId, undefined, merged.currency);

  const nextVersion = existing.currentVersion + 1;
  const nextApprovalStatus = "draft"; // Material edit requires re-review
  const budgetChanged =
    merged.totalBudgetMinor !== existing.totalBudgetMinor ||
    (merged.dailyBudgetMinor ?? null) !== (existing.dailyBudgetMinor ?? null);

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(campaigns)
      .set({
        name: merged.name,
        objective: merged.objective,
        pricingModel: merged.pricingModel,
        currency: merged.currency,
        unitPriceMinor: merged.unitPriceMinor,
        totalBudgetMinor: merged.totalBudgetMinor,
        dailyBudgetMinor: merged.dailyBudgetMinor ?? null,
        fixedPlacementRef: merged.fixedPlacementRef ?? null,
        startAt: new Date(merged.startAt),
        endAt: new Date(merged.endAt),
        timezone: merged.timezone,
        targeting: merged.targeting,
        approvalStatus: nextApprovalStatus,
        currentVersion: nextVersion,
        updatedAt: new Date(),
      })
      .where(eq(campaigns.id, existing.id))
      .returning();

    await tx.insert(campaignVersions).values({
      campaignId: existing.id,
      organizationId,
      versionNumber: nextVersion,
      snapshot: merged as unknown as Record<string, unknown>,
      approvalStatus: nextApprovalStatus,
      createdBy: userId,
    });

    if (budgetChanged) {
      await tx.insert(campaignBudgetHistory).values({
        campaignId: existing.id,
        organizationId,
        previousTotalMinor: existing.totalBudgetMinor,
        newTotalMinor: merged.totalBudgetMinor,
        previousDailyMinor: existing.dailyBudgetMinor,
        newDailyMinor: merged.dailyBudgetMinor ?? null,
        currency: merged.currency,
        changedBy: userId,
        reason: input.budgetChangeReason ?? "Campaign budget updated",
      });
    }

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "campaign.updated",
      targetType: "campaign",
      targetId: existing.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { versionNumber: nextVersion, budgetChanged },
    });

    return updated!;
  });
}

export async function duplicateCampaign(
  db: Database,
  organizationId: string,
  campaignId: string,
  userId: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE);

  const [existing] = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AuthError("NOT_FOUND", "Campaign not found", 404);
  }

  return createCampaign(
    db,
    organizationId,
    userId,
    {
      name: `${existing.name} (Copy)`.slice(0, 140),
      objective: existing.objective as CreateCampaignRequest["objective"],
      pricingModel: existing.pricingModel as CreateCampaignRequest["pricingModel"],
      currency: existing.currency as CreateCampaignRequest["currency"],
      unitPriceMinor: existing.unitPriceMinor,
      totalBudgetMinor: existing.totalBudgetMinor,
      dailyBudgetMinor: existing.dailyBudgetMinor,
      fixedPlacementRef: existing.fixedPlacementRef,
      startAt: existing.startAt.toISOString(),
      endAt: existing.endAt.toISOString(),
      timezone: existing.timezone,
      targeting: existing.targeting,
    },
    ctx,
  );
}

export async function submitCampaign(
  db: Database,
  organizationId: string,
  campaignId: string,
  userId: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE);

  const [existing] = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AuthError("NOT_FOUND", "Campaign not found", 404);
  }
  if (!["draft", "changes_required", "rejected"].includes(existing.approvalStatus)) {
    throw new AuthError(
      "INVALID_STATE",
      `Cannot submit campaign from approvalStatus ${existing.approvalStatus}`,
      409,
    );
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(campaigns)
      .set({ approvalStatus: "submitted", updatedAt: new Date() })
      .where(eq(campaigns.id, existing.id))
      .returning();

    await tx
      .update(campaignVersions)
      .set({ approvalStatus: "submitted" })
      .where(
        and(
          eq(campaignVersions.campaignId, existing.id),
          eq(campaignVersions.versionNumber, existing.currentVersion),
        ),
      );

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "campaign.submitted",
      targetType: "campaign",
      targetId: existing.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { versionNumber: existing.currentVersion },
    });

    return updated!;
  });
}

export async function setCampaignActivation(
  db: Database,
  organizationId: string,
  campaignId: string,
  userId: string,
  activationStatus: "paused" | "archived",
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE);

  const [existing] = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AuthError("NOT_FOUND", "Campaign not found", 404);
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(campaigns)
      .set({ activationStatus, updatedAt: new Date() })
      .where(eq(campaigns.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: `campaign.${activationStatus}`,
      targetType: "campaign",
      targetId: existing.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { previousActivationStatus: existing.activationStatus },
    });

    return updated!;
  });
}
