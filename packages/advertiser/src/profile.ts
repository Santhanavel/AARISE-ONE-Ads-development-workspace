import { and, eq } from "drizzle-orm";
import { PERMISSIONS, type UpsertAdvertiserProfileRequest } from "@aarise/contracts";
import {
  advertiserProfiles,
  auditLogs,
  marketEnablement,
  organizations,
  type Database,
} from "@aarise/database";
import {
  AuthError,
  getOrgMembership,
  requireOrgPermission,
  type RequestContext,
} from "@aarise/auth";

export async function assertAdvertiserOrgAndMarket(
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

  if (!org) {
    throw new AuthError("NOT_FOUND", "Organization not found", 404);
  }
  if (!org.capabilities.includes("advertiser")) {
    throw new AuthError(
      "CAPABILITY_REQUIRED",
      "Organization does not have advertiser capability enabled",
      403,
    );
  }

  const targetCountry = countryCode ?? org.countryCode;
  const [market] = await db
    .select()
    .from(marketEnablement)
    .where(eq(marketEnablement.countryCode, targetCountry))
    .limit(1);

  if (!market || !market.isEnabled || !market.advertiserOnboardingAllowed) {
    throw new AuthError(
      "MARKET_DISABLED",
      `Advertiser operations are not enabled for country ${targetCountry}`,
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

export async function getAdvertiserProfile(
  db: Database,
  organizationId: string,
  userId: string,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  const [profile] = await db
    .select()
    .from(advertiserProfiles)
    .where(eq(advertiserProfiles.organizationId, organizationId))
    .limit(1);

  return profile ?? null;
}

export async function upsertAdvertiserProfile(
  db: Database,
  organizationId: string,
  userId: string,
  input: UpsertAdvertiserProfileRequest,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_PROFILE_MANAGE);

  await assertAdvertiserOrgAndMarket(db, organizationId, input.countryCode, input.currency);

  const [existing] = await db
    .select()
    .from(advertiserProfiles)
    .where(eq(advertiserProfiles.organizationId, organizationId))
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
        .update(advertiserProfiles)
        .set({
          ...input,
          verificationStatus: nextStatus,
          updatedAt: now,
        })
        .where(eq(advertiserProfiles.id, existing.id))
        .returning();
      profile = updated!;
    } else {
      const [inserted] = await tx
        .insert(advertiserProfiles)
        .values({
          organizationId,
          ...input,
          verificationStatus: "draft",
        })
        .returning();
      profile = inserted!;
    }

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: existing ? "advertiser.profile_updated" : "advertiser.profile_created",
      targetType: "advertiser_profile",
      targetId: profile.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        countryCode: profile.countryCode,
        currency: profile.currency,
        verificationStatus: profile.verificationStatus,
      },
    });

    return profile;
  });
}

export async function submitAdvertiserProfile(
  db: Database,
  organizationId: string,
  userId: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_PROFILE_MANAGE);

  const [profile] = await db
    .select()
    .from(advertiserProfiles)
    .where(
      and(
        eq(advertiserProfiles.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!profile) {
    throw new AuthError("NOT_FOUND", "Create an advertiser profile before submitting", 404);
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
      .update(advertiserProfiles)
      .set({
        verificationStatus: "pending_review",
        updatedAt: new Date(),
      })
      .where(eq(advertiserProfiles.id, profile.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "advertiser.profile_submitted",
      targetType: "advertiser_profile",
      targetId: profile.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { previousStatus: profile.verificationStatus },
    });

    return updated!;
  });
}
