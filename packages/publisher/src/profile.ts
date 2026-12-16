import { eq } from "drizzle-orm";
import { PERMISSIONS, type UpsertPublisherProfileRequest } from "@aarise/contracts";
import {
  auditLogs,
  marketEnablement,
  organizations,
  publisherProfiles,
  type Database,
} from "@aarise/database";
import {
  AuthError,
  getOrgMembership,
  requireOrgPermission,
  type RequestContext,
} from "@aarise/auth";

export async function assertPublisherOrgAndMarket(
  db: Database,
  organizationId: string,
  countryCode?: string,
  currency?: string,
) {
  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);

  if (!org) throw new AuthError("NOT_FOUND", "Organization not found", 404);
  if (!org.capabilities.includes("publisher")) {
    throw new AuthError(
      "CAPABILITY_REQUIRED",
      "Organization does not have publisher capability enabled",
      403,
    );
  }

  const targetCountry = countryCode ?? org.countryCode;
  const [market] = await db
    .select()
    .from(marketEnablement)
    .where(eq(marketEnablement.countryCode, targetCountry))
    .limit(1);

  if (!market || !market.isEnabled || !market.publisherOnboardingAllowed) {
    throw new AuthError(
      "MARKET_DISABLED",
      `Publisher operations are not enabled for country ${targetCountry}`,
      403,
    );
  }

  if (currency && !market.supportedCurrencies.includes(currency)) {
    throw new AuthError(
      "CURRENCY_DISABLED",
      `Currency ${currency} is not enabled in market ${targetCountry}`,
      403,
    );
  }

  return { org, market };
}

export async function getPublisherProfile(
  db: Database,
  organizationId: string,
  userId: string,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  const [profile] = await db
    .select()
    .from(publisherProfiles)
    .where(eq(publisherProfiles.organizationId, organizationId))
    .limit(1);

  return profile ?? null;
}

export async function upsertPublisherProfile(
  db: Database,
  organizationId: string,
  userId: string,
  input: UpsertPublisherProfileRequest,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PROFILE_MANAGE);

  await assertPublisherOrgAndMarket(db, organizationId, input.countryCode, input.currency);

  const [existing] = await db
    .select()
    .from(publisherProfiles)
    .where(eq(publisherProfiles.organizationId, organizationId))
    .limit(1);

  const now = new Date();
  return db.transaction(async (tx) => {
    let profile;
    if (existing) {
      const nextStatus =
        existing.verificationStatus === "approved"
          ? "resubmission_required"
          : existing.verificationStatus;

      const [updated] = await tx
        .update(publisherProfiles)
        .set({
          ...input,
          websiteUrl: input.websiteUrl ?? null,
          verificationStatus: nextStatus,
          updatedAt: now,
        })
        .where(eq(publisherProfiles.id, existing.id))
        .returning();
      profile = updated!;
    } else {
      const [inserted] = await tx
        .insert(publisherProfiles)
        .values({
          organizationId,
          ...input,
          websiteUrl: input.websiteUrl ?? null,
          verificationStatus: "draft",
        })
        .returning();
      profile = inserted!;
    }

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: existing ? "publisher.profile_updated" : "publisher.profile_created",
      targetType: "publisher_profile",
      targetId: profile.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { countryCode: profile.countryCode, currency: profile.currency },
    });

    return profile;
  });
}

export async function submitPublisherProfile(
  db: Database,
  organizationId: string,
  userId: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PROFILE_MANAGE);

  const [profile] = await db
    .select()
    .from(publisherProfiles)
    .where(eq(publisherProfiles.organizationId, organizationId))
    .limit(1);

  if (!profile) {
    throw new AuthError("NOT_FOUND", "Create a publisher profile before submitting", 404);
  }
  if (!["draft", "rejected", "resubmission_required"].includes(profile.verificationStatus)) {
    throw new AuthError(
      "INVALID_STATE",
      `Cannot submit profile from status ${profile.verificationStatus}`,
      409,
    );
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(publisherProfiles)
      .set({ verificationStatus: "pending_review", updatedAt: new Date() })
      .where(eq(publisherProfiles.id, profile.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "publisher.profile_submitted",
      targetType: "publisher_profile",
      targetId: profile.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { previousStatus: profile.verificationStatus },
    });

    return updated!;
  });
}
