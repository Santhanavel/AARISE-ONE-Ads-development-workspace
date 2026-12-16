import { and, desc, eq, inArray } from "drizzle-orm";
import { PERMISSIONS, type ModerationDecisionRequest } from "@aarise/contracts";
import {
  verifyLandingPage,
  type DnsResolver,
  type LandingPageVerificationResult,
} from "@aarise/domain";
import {
  advertiserProfiles,
  auditLogs,
  campaigns,
  campaignVersions,
  creatives,
  creativeVersions,
  moderationReviews,
  type Database,
} from "@aarise/database";
import {
  AuthError,
  getOrgMembership,
  requireStaffPermission,
  type RequestContext,
} from "@aarise/auth";

async function assertNotSelfReview(
  db: Database,
  organizationId: string,
  reviewerUserId: string,
): Promise<void> {
  const membership = await getOrgMembership(db, organizationId, reviewerUserId);
  if (membership && membership.membershipStatus === "active") {
    throw new AuthError(
      "SELF_APPROVAL_FORBIDDEN",
      "A staff member cannot review or approve submissions for their own organization",
      403,
    );
  }
}

export async function listModerationQueue(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  // Require at least one reviewer permission + MFA
  const hasAdv = (() => {
    try {
      requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_ADVERTISER, mfaVerified);
      return true;
    } catch (e) {
      if (e instanceof AuthError && e.code === "MFA_REQUIRED") throw e;
      return false;
    }
  })();

  const hasCamp = (() => {
    try {
      requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_CAMPAIGN, mfaVerified);
      return true;
    } catch (e) {
      if (e instanceof AuthError && e.code === "MFA_REQUIRED") throw e;
      return false;
    }
  })();

  if (!hasAdv && !hasCamp) {
    throw new AuthError("FORBIDDEN", "Staff moderation permission required", 403);
  }

  const [pendingAdvertisers, pendingCampaigns, pendingCreatives] = await Promise.all([
    hasAdv
      ? db
          .select()
          .from(advertiserProfiles)
          .where(eq(advertiserProfiles.verificationStatus, "pending_review"))
          .orderBy(desc(advertiserProfiles.updatedAt))
      : Promise.resolve([]),
    hasCamp
      ? db
          .select()
          .from(campaigns)
          .where(inArray(campaigns.approvalStatus, ["submitted", "under_review"]))
          .orderBy(desc(campaigns.updatedAt))
      : Promise.resolve([]),
    hasCamp
      ? db
          .select()
          .from(creatives)
          .where(inArray(creatives.approvalStatus, ["submitted", "under_review"]))
          .orderBy(desc(creatives.updatedAt))
      : Promise.resolve([]),
  ]);

  const creativeIds = pendingCreatives.map((c) => c.id);
  const advOrgIds = Array.from(new Set(pendingCreatives.map((c) => c.organizationId)));

  const [versions, advProfilesForCreatives, lpAuditRows] = await Promise.all([
    creativeIds.length > 0
      ? db.select().from(creativeVersions).where(inArray(creativeVersions.creativeId, creativeIds))
      : Promise.resolve([]),
    advOrgIds.length > 0
      ? db
          .select({
            organizationId: advertiserProfiles.organizationId,
            displayName: advertiserProfiles.displayName,
          })
          .from(advertiserProfiles)
          .where(inArray(advertiserProfiles.organizationId, advOrgIds))
      : Promise.resolve([]),
    creativeIds.length > 0
      ? db
          .select()
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.action, "admin.creative.landing_page_checked"),
              inArray(auditLogs.targetId, creativeIds),
            ),
          )
          .orderBy(desc(auditLogs.createdAt))
      : Promise.resolve([]),
  ]);

  const enrichedCreatives = pendingCreatives.map((cr) => {
    const latestVersion =
      versions.find(
        (v) => v.creativeId === cr.id && v.versionNumber === cr.currentVersion,
      ) ?? null;
    const advProfile = advProfilesForCreatives.find((p) => p.organizationId === cr.organizationId);
    const landingPageChecks = lpAuditRows
      .filter((l) => l.targetId === cr.id)
      .map((l) => {
        const meta = l.metadata as Record<string, unknown>;
        const isCurrentTuple =
          meta.creativeVersion === cr.currentVersion &&
          meta.submittedUrl === latestVersion?.destinationUrl;
        return {
          id: l.id,
          ...meta,
          isStale: !isCurrentTuple,
        };
      });
    const latestLandingPageCheck =
      landingPageChecks.find((c) => !c.isStale) ?? null;

    return {
      ...cr,
      advertiserDisplayName: advProfile?.displayName ?? null,
      latestVersion,
      latestLandingPageCheck,
      landingPageChecks,
    };
  });

  return {
    advertiserProfiles: pendingAdvertisers,
    campaigns: pendingCampaigns,
    creatives: enrichedCreatives,
  };
}

export async function runCreativeLandingPageCheck(
  db: Database,
  creativeId: string,
  reviewerUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  ctx: RequestContext,
  deps?: { dnsResolver?: DnsResolver; fetchImpl?: typeof fetch },
): Promise<{
  creativeId: string;
  creativeVersion: number;
  result: LandingPageVerificationResult;
}> {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_CAMPAIGN, mfaVerified);

  const [creative] = await db
    .select()
    .from(creatives)
    .where(eq(creatives.id, creativeId))
    .limit(1);

  if (!creative) throw new AuthError("NOT_FOUND", "Creative not found", 404);

  const [version] = await db
    .select()
    .from(creativeVersions)
    .where(
      and(
        eq(creativeVersions.creativeId, creative.id),
        eq(creativeVersions.versionNumber, creative.currentVersion),
      ),
    )
    .limit(1);

  if (!version) throw new AuthError("NOT_FOUND", "Creative version not found", 404);

  const result = await verifyLandingPage({
    url: version.destinationUrl,
    creativeHeadline: version.headline,
    creativeBody: version.body,
    dnsResolver: deps?.dnsResolver,
    fetchImpl: deps?.fetchImpl,
  });

  await db.insert(auditLogs).values({
    actorUserId: reviewerUserId,
    organizationId: creative.organizationId,
    action: "admin.creative.landing_page_checked",
    targetType: "creative",
    targetId: creative.id,
    requestId: ctx.requestId,
    metadata: {
      creativeId: creative.id,
      creativeVersion: creative.currentVersion,
      ...result,
    },
  });

  return {
    creativeId: creative.id,
    creativeVersion: creative.currentVersion,
    result,
  };
}

export async function reviewAdvertiserProfile(
  db: Database,
  profileId: string,
  reviewerUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  input: ModerationDecisionRequest,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_ADVERTISER, mfaVerified);

  const [profile] = await db
    .select()
    .from(advertiserProfiles)
    .where(eq(advertiserProfiles.id, profileId))
    .limit(1);

  if (!profile) throw new AuthError("NOT_FOUND", "Advertiser profile not found", 404);
  await assertNotSelfReview(db, profile.organizationId, reviewerUserId);

  if (profile.verificationStatus !== "pending_review") {
    throw new AuthError(
      "INVALID_STATE",
      `Profile is in ${profile.verificationStatus} state, not pending_review`,
      409,
    );
  }

  const nextStatus =
    input.decision === "approve"
      ? "approved"
      : input.decision === "reject"
        ? "rejected"
        : "resubmission_required";

  const now = new Date();
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(advertiserProfiles)
      .set({
        verificationStatus: nextStatus,
        reviewedBy: reviewerUserId,
        reviewedAt: now,
        rejectionReason: input.decision === "approve" ? null : input.notes,
        updatedAt: now,
      })
      .where(eq(advertiserProfiles.id, profile.id))
      .returning();

    await tx.insert(moderationReviews).values({
      entityType: "advertiser_profile",
      entityId: profile.id,
      organizationId: profile.organizationId,
      decision: input.decision,
      reasonCode: input.reasonCode,
      notes: input.notes,
      reviewerUserId,
    });

    await tx.insert(auditLogs).values({
      actorUserId: reviewerUserId,
      organizationId: profile.organizationId,
      action: `moderation.advertiser_${input.decision}`,
      targetType: "advertiser_profile",
      targetId: profile.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { reasonCode: input.reasonCode, nextStatus },
    });

    return updated!;
  });
}

export async function reviewCampaign(
  db: Database,
  campaignId: string,
  reviewerUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  input: ModerationDecisionRequest,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_CAMPAIGN, mfaVerified);

  const [campaign] = await db
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1);

  if (!campaign) throw new AuthError("NOT_FOUND", "Campaign not found", 404);
  await assertNotSelfReview(db, campaign.organizationId, reviewerUserId);

  if (!["submitted", "under_review"].includes(campaign.approvalStatus)) {
    throw new AuthError(
      "INVALID_STATE",
      `Campaign is in ${campaign.approvalStatus} state and cannot be reviewed`,
      409,
    );
  }

  const nextStatus =
    input.decision === "approve"
      ? "approved"
      : input.decision === "reject"
        ? "rejected"
        : "changes_required";

  const now = new Date();
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(campaigns)
      .set({
        approvalStatus: nextStatus,
        updatedAt: now,
      })
      .where(eq(campaigns.id, campaign.id))
      .returning();

    await tx
      .update(campaignVersions)
      .set({ approvalStatus: nextStatus })
      .where(
        and(
          eq(campaignVersions.campaignId, campaign.id),
          eq(campaignVersions.versionNumber, campaign.currentVersion),
        ),
      );

    await tx.insert(moderationReviews).values({
      entityType: "campaign",
      entityId: campaign.id,
      organizationId: campaign.organizationId,
      versionNumber: campaign.currentVersion,
      decision: input.decision,
      reasonCode: input.reasonCode,
      notes: input.notes,
      reviewerUserId,
    });

    await tx.insert(auditLogs).values({
      actorUserId: reviewerUserId,
      organizationId: campaign.organizationId,
      action: `moderation.campaign_${input.decision}`,
      targetType: "campaign",
      targetId: campaign.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        versionNumber: campaign.currentVersion,
        reasonCode: input.reasonCode,
        nextStatus,
      },
    });

    return updated!;
  });
}

export async function reviewCreative(
  db: Database,
  creativeId: string,
  reviewerUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  input: ModerationDecisionRequest,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_CAMPAIGN, mfaVerified);

  const [creative] = await db
    .select()
    .from(creatives)
    .where(eq(creatives.id, creativeId))
    .limit(1);

  if (!creative) throw new AuthError("NOT_FOUND", "Creative not found", 404);
  await assertNotSelfReview(db, creative.organizationId, reviewerUserId);

  if (!["submitted", "under_review"].includes(creative.approvalStatus)) {
    throw new AuthError(
      "INVALID_STATE",
      `Creative is in ${creative.approvalStatus} state and cannot be reviewed`,
      409,
    );
  }

  const nextStatus =
    input.decision === "approve"
      ? "approved"
      : input.decision === "reject"
        ? "rejected"
        : "changes_required";

  const now = new Date();
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(creatives)
      .set({
        approvalStatus: nextStatus,
        updatedAt: now,
      })
      .where(eq(creatives.id, creative.id))
      .returning();

    await tx
      .update(creativeVersions)
      .set({
        approvalStatus: nextStatus,
        reviewedBy: reviewerUserId,
        reviewedAt: now,
        rejectionReason: input.decision === "approve" ? null : input.notes,
      })
      .where(
        and(
          eq(creativeVersions.creativeId, creative.id),
          eq(creativeVersions.versionNumber, creative.currentVersion),
        ),
      );

    await tx.insert(moderationReviews).values({
      entityType: "creative",
      entityId: creative.id,
      organizationId: creative.organizationId,
      versionNumber: creative.currentVersion,
      decision: input.decision,
      reasonCode: input.reasonCode,
      notes: input.notes,
      reviewerUserId,
    });

    await tx.insert(auditLogs).values({
      actorUserId: reviewerUserId,
      organizationId: creative.organizationId,
      action: `moderation.creative_${input.decision}`,
      targetType: "creative",
      targetId: creative.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        versionNumber: creative.currentVersion,
        reasonCode: input.reasonCode,
        nextStatus,
      },
    });

    return updated!;
  });
}

export async function emergencyPauseCampaign(
  db: Database,
  campaignId: string,
  staffUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  reason: string,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_CAMPAIGN, mfaVerified);

  const [campaign] = await db
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1);

  if (!campaign) throw new AuthError("NOT_FOUND", "Campaign not found", 404);

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(campaigns)
      .set({ emergencyPauseStatus: "paused", updatedAt: new Date() })
      .where(eq(campaigns.id, campaign.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: staffUserId,
      organizationId: campaign.organizationId,
      action: "moderation.campaign_emergency_paused",
      targetType: "campaign",
      targetId: campaign.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { reason },
    });

    return updated!;
  });
}
