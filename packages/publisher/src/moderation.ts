import { desc, eq, inArray } from "drizzle-orm";
import { PERMISSIONS, type ModerationDecisionRequest } from "@aarise/contracts";
import {
  adUnits,
  auditLogs,
  moderationReviews,
  publisherProfiles,
  publisherProperties,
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

export async function listPublisherModerationQueue(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_PUBLISHER, mfaVerified);

  const [profiles, properties, units] = await Promise.all([
    db
      .select()
      .from(publisherProfiles)
      .where(eq(publisherProfiles.verificationStatus, "pending_review"))
      .orderBy(desc(publisherProfiles.updatedAt)),
    db
      .select()
      .from(publisherProperties)
      .where(inArray(publisherProperties.approvalStatus, ["submitted", "under_review"]))
      .orderBy(desc(publisherProperties.updatedAt)),
    db
      .select()
      .from(adUnits)
      .where(eq(adUnits.approvalStatus, "submitted"))
      .orderBy(desc(adUnits.updatedAt)),
  ]);

  return { publisherProfiles: profiles, properties, adUnits: units };
}

export async function reviewPublisherProfile(
  db: Database,
  profileId: string,
  reviewerUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  input: ModerationDecisionRequest,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_PUBLISHER, mfaVerified);

  const [profile] = await db
    .select()
    .from(publisherProfiles)
    .where(eq(publisherProfiles.id, profileId))
    .limit(1);

  if (!profile) throw new AuthError("NOT_FOUND", "Publisher profile not found", 404);
  await assertNotSelfReview(db, profile.organizationId, reviewerUserId);

  if (profile.verificationStatus !== "pending_review") {
    throw new AuthError("INVALID_STATE", `Profile is ${profile.verificationStatus}`, 409);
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
      .update(publisherProfiles)
      .set({
        verificationStatus: nextStatus,
        reviewedBy: reviewerUserId,
        reviewedAt: now,
        rejectionReason: input.decision === "approve" ? null : input.notes,
        updatedAt: now,
      })
      .where(eq(publisherProfiles.id, profile.id))
      .returning();

    await tx.insert(moderationReviews).values({
      entityType: "publisher_profile",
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
      action: `moderation.publisher_profile_${input.decision}`,
      targetType: "publisher_profile",
      targetId: profile.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { reasonCode: input.reasonCode, nextStatus },
    });

    return updated!;
  });
}

export async function reviewPublisherProperty(
  db: Database,
  propertyId: string,
  reviewerUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  input: ModerationDecisionRequest,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_PUBLISHER, mfaVerified);

  const [property] = await db
    .select()
    .from(publisherProperties)
    .where(eq(publisherProperties.id, propertyId))
    .limit(1);

  if (!property) throw new AuthError("NOT_FOUND", "Publisher property not found", 404);
  await assertNotSelfReview(db, property.organizationId, reviewerUserId);

  if (input.decision === "approve" && property.ownershipVerificationStatus !== "verified") {
    throw new AuthError(
      "OWNERSHIP_NOT_VERIFIED",
      "Cannot approve property without verified ownership",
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
      .update(publisherProperties)
      .set({
        approvalStatus: nextStatus,
        isActive: input.decision === "approve",
        reviewedBy: reviewerUserId,
        reviewedAt: now,
        rejectionReason: input.decision === "approve" ? null : input.notes,
        updatedAt: now,
      })
      .where(eq(publisherProperties.id, property.id))
      .returning();

    await tx.insert(moderationReviews).values({
      entityType: "publisher_property",
      entityId: property.id,
      organizationId: property.organizationId,
      decision: input.decision,
      reasonCode: input.reasonCode,
      notes: input.notes,
      reviewerUserId,
    });

    await tx.insert(auditLogs).values({
      actorUserId: reviewerUserId,
      organizationId: property.organizationId,
      action: `moderation.publisher_property_${input.decision}`,
      targetType: "publisher_property",
      targetId: property.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { reasonCode: input.reasonCode, nextStatus },
    });

    return updated!;
  });
}

export async function suspendPublisherProperty(
  db: Database,
  propertyId: string,
  reviewerUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  reason: string,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_PUBLISHER, mfaVerified);

  const [property] = await db
    .select()
    .from(publisherProperties)
    .where(eq(publisherProperties.id, propertyId))
    .limit(1);

  if (!property) throw new AuthError("NOT_FOUND", "Publisher property not found", 404);

  const now = new Date();
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(publisherProperties)
      .set({
        approvalStatus: "suspended",
        isActive: false,
        rejectionReason: reason,
        updatedAt: now,
      })
      .where(eq(publisherProperties.id, property.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: reviewerUserId,
      organizationId: property.organizationId,
      action: "moderation.publisher_property_suspended",
      targetType: "publisher_property",
      targetId: property.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { reason },
    });

    return updated!;
  });
}

export async function reviewAdUnit(
  db: Database,
  adUnitId: string,
  reviewerUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  input: ModerationDecisionRequest,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_REVIEW_PUBLISHER, mfaVerified);

  const [unit] = await db
    .select()
    .from(adUnits)
    .where(eq(adUnits.id, adUnitId))
    .limit(1);

  if (!unit) throw new AuthError("NOT_FOUND", "Ad unit not found", 404);
  await assertNotSelfReview(db, unit.organizationId, reviewerUserId);

  const nextStatus = input.decision === "approve" ? "approved" : "rejected";
  const now = new Date();

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(adUnits)
      .set({
        approvalStatus: nextStatus,
        isActive: input.decision === "approve",
        reviewedBy: reviewerUserId,
        reviewedAt: now,
        rejectionReason: input.decision === "approve" ? null : input.notes,
        updatedAt: now,
      })
      .where(eq(adUnits.id, unit.id))
      .returning();

    await tx.insert(moderationReviews).values({
      entityType: "ad_unit",
      entityId: unit.id,
      organizationId: unit.organizationId,
      decision: input.decision,
      reasonCode: input.reasonCode,
      notes: input.notes,
      reviewerUserId,
    });

    await tx.insert(auditLogs).values({
      actorUserId: reviewerUserId,
      organizationId: unit.organizationId,
      action: `moderation.ad_unit_${input.decision}`,
      targetType: "ad_unit",
      targetId: unit.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { reasonCode: input.reasonCode, nextStatus },
    });

    return updated!;
  });
}
