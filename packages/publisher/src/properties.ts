import { and, desc, eq } from "drizzle-orm";
import {
  PERMISSIONS,
  SENSITIVE_AD_CATEGORIES,
  type CreatePropertyRequest,
  type CreateVerificationChallengeRequest,
  type UpdateRestrictionsRequest,
  type VerifyPropertyChallengeRequest,
} from "@aarise/contracts";
import {
  adUnits,
  auditLogs,
  moderationReviews,
  propertyRestrictions,
  propertyVerificationChallenges,
  publisherProperties,
  type Database,
} from "@aarise/database";
import {
  SandboxAppOwnershipVerifier,
  normalizeAndValidateDomain,
  verifyDomainOwnership,
  type AppOwnershipVerifier,
  type DnsResolver,
  type HttpFetcher,
} from "@aarise/domain";
import {
  AuthError,
  generateOpaqueToken,
  getOrgMembership,
  hashToken,
  requireOrgPermission,
  type RequestContext,
} from "@aarise/auth";
import { assertPublisherOrgAndMarket } from "./profile";

const CHALLENGE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export async function listProperties(db: Database, organizationId: string, userId: string) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  return db
    .select()
    .from(publisherProperties)
    .where(eq(publisherProperties.organizationId, organizationId))
    .orderBy(desc(publisherProperties.createdAt));
}

export async function getPropertyDetail(
  db: Database,
  organizationId: string,
  propertyId: string,
  userId: string,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  const [property] = await db
    .select()
    .from(publisherProperties)
    .where(
      and(
        eq(publisherProperties.id, propertyId),
        eq(publisherProperties.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!property) {
    throw new AuthError("NOT_FOUND", "Property not found", 404);
  }

  const [challenges, restrictions, units, reviews] = await Promise.all([
    db
      .select()
      .from(propertyVerificationChallenges)
      .where(
        and(
          eq(propertyVerificationChallenges.propertyId, propertyId),
          eq(propertyVerificationChallenges.organizationId, organizationId),
        ),
      )
      .orderBy(desc(propertyVerificationChallenges.createdAt)),
    db
      .select()
      .from(propertyRestrictions)
      .where(
        and(
          eq(propertyRestrictions.propertyId, propertyId),
          eq(propertyRestrictions.organizationId, organizationId),
        ),
      )
      .limit(1),
    db
      .select()
      .from(adUnits)
      .where(and(eq(adUnits.propertyId, propertyId), eq(adUnits.organizationId, organizationId))),
    db
      .select()
      .from(moderationReviews)
      .where(
        and(
          eq(moderationReviews.entityType, "publisher_property"),
          eq(moderationReviews.entityId, propertyId),
          eq(moderationReviews.organizationId, organizationId),
        ),
      )
      .orderBy(desc(moderationReviews.createdAt)),
  ]);

  return {
    property,
    challenges,
    restrictions: restrictions[0] ?? null,
    adUnits: units,
    reviews,
  };
}

export async function createProperty(
  db: Database,
  organizationId: string,
  userId: string,
  input: CreatePropertyRequest,
  ctx: RequestContext,
  options?: { allowLocalDevDomain?: boolean },
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PROPERTY_MANAGE);

  await assertPublisherOrgAndMarket(db, organizationId);

  let normalizedDomainOrPkg = input.domainOrPackage.trim().toLowerCase();
  if (input.propertyType === "website") {
    const isLocalDevDomain =
      options?.allowLocalDevDomain &&
      (normalizedDomainOrPkg === "localhost" ||
        normalizedDomainOrPkg.endsWith(".localhost") ||
        normalizedDomainOrPkg.endsWith(".local"));
    if (!isLocalDevDomain) {
      try {
        normalizedDomainOrPkg = normalizeAndValidateDomain(input.domainOrPackage);
      } catch (err) {
        throw new AuthError(
          "INVALID_DOMAIN",
          err instanceof Error ? err.message : "Invalid website domain",
          400,
        );
      }
    }
  }

  return db.transaction(async (tx) => {
    const [property] = await tx
      .insert(publisherProperties)
      .values({
        organizationId,
        propertyType: input.propertyType,
        displayName: input.displayName,
        domainOrPackage: normalizedDomainOrPkg,
        storeUrl: input.storeUrl ?? null,
        category: input.category,
        audienceContext: input.audienceContext,
        countryCodes: input.countryCodes,
        languages: input.languages,
        ownershipVerificationStatus: "unverified",
        approvalStatus: "draft",
        isActive: false,
        createdBy: userId,
      })
      .returning();

    if (!property) throw new Error("Failed to create property");

    // Default safe restrictions (sensitive categories blocked by default)
    await tx.insert(propertyRestrictions).values({
      propertyId: property.id,
      organizationId,
      blockedCategories: [...SENSITIVE_AD_CATEGORIES],
      blockedAdvertiserOrgIds: [],
      allowedFormats: ["image_banner", "video", "native", "text", "sponsored_listing"],
      sensitiveCategoriesBlocked: true,
      updatedBy: userId,
    });

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "publisher.property_created",
      targetType: "publisher_property",
      targetId: property.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        propertyType: property.propertyType,
        domainOrPackage: property.domainOrPackage,
        audienceContext: property.audienceContext,
      },
    });

    return property;
  });
}

export async function createVerificationChallenge(
  db: Database,
  organizationId: string,
  propertyId: string,
  userId: string,
  input: CreateVerificationChallengeRequest,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PROPERTY_MANAGE);

  const [property] = await db
    .select()
    .from(publisherProperties)
    .where(
      and(
        eq(publisherProperties.id, propertyId),
        eq(publisherProperties.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!property) throw new AuthError("NOT_FOUND", "Property not found", 404);

  if (property.propertyType === "website" && input.method === "app_store_evidence") {
    throw new AuthError("INVALID_METHOD", "Websites must use DNS TXT, HTML meta, or file verification", 400);
  }
  if (property.propertyType !== "website" && input.method !== "app_store_evidence") {
    throw new AuthError("INVALID_METHOD", "Mobile apps must use app_store_evidence verification", 400);
  }

  const rawToken = generateOpaqueToken(24);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);

  const expectedLocation =
    input.method === "dns_txt"
      ? `TXT ${property.domainOrPackage} -> aarise-ads-verification=${rawToken}`
      : input.method === "html_meta"
        ? `https://${property.domainOrPackage}/ <meta name="aarise-ads-verification" content="${rawToken}">`
        : input.method === "verification_file"
          ? `https://${property.domainOrPackage}/.well-known/aarise-ads-verification.txt`
          : `App evidence for ${property.domainOrPackage}: aarise-app-verify:${rawToken}`;

  return db.transaction(async (tx) => {
    const [challenge] = await tx
      .insert(propertyVerificationChallenges)
      .values({
        propertyId,
        organizationId,
        method: input.method,
        token: rawToken,
        tokenHash,
        expectedLocation,
        status: "pending",
        expiresAt,
      })
      .returning();

    await tx
      .update(publisherProperties)
      .set({ ownershipVerificationStatus: "pending", updatedAt: new Date() })
      .where(eq(publisherProperties.id, propertyId));

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "publisher.verification_challenge_created",
      targetType: "publisher_property",
      targetId: propertyId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { method: input.method },
    });

    return challenge!;
  });
}

export async function verifyPropertyOwnership(
  db: Database,
  organizationId: string,
  propertyId: string,
  userId: string,
  input: VerifyPropertyChallengeRequest,
  ctx: RequestContext,
  deps?: {
    dnsResolver?: DnsResolver;
    httpFetcher?: HttpFetcher;
    appVerifier?: AppOwnershipVerifier;
    allowLocalDevDomain?: boolean;
  },
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PROPERTY_MANAGE);

  const [property] = await db
    .select()
    .from(publisherProperties)
    .where(
      and(
        eq(publisherProperties.id, propertyId),
        eq(publisherProperties.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!property) throw new AuthError("NOT_FOUND", "Property not found", 404);

  const [challenge] = await db
    .select()
    .from(propertyVerificationChallenges)
    .where(
      and(
        eq(propertyVerificationChallenges.id, input.challengeId),
        eq(propertyVerificationChallenges.propertyId, propertyId),
        eq(propertyVerificationChallenges.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!challenge) throw new AuthError("NOT_FOUND", "Verification challenge not found", 404);

  const now = new Date();
  if (challenge.expiresAt <= now) {
    await db
      .update(propertyVerificationChallenges)
      .set({ status: "expired", failureReason: "Verification token expired" })
      .where(eq(propertyVerificationChallenges.id, challenge.id));
    throw new AuthError("CHALLENGE_EXPIRED", "Verification challenge has expired", 410);
  }

  let outcome;
  if (property.propertyType === "website") {
    const isLocalDevDomain =
      deps?.allowLocalDevDomain &&
      (property.domainOrPackage === "localhost" ||
        property.domainOrPackage.endsWith(".localhost") ||
        property.domainOrPackage.endsWith(".local"));

    if (isLocalDevDomain) {
      // Safe development-only verification adapter for local domains (never active in staging/prod)
      outcome = { verified: true };
    } else {
      outcome = await verifyDomainOwnership({
        method: challenge.method as "dns_txt" | "html_meta" | "verification_file",
        domain: property.domainOrPackage,
        expectedToken: challenge.token,
        dnsResolver: deps?.dnsResolver,
        httpFetcher: deps?.httpFetcher,
      });
    }
  } else {
    const appVerifier = deps?.appVerifier ?? new SandboxAppOwnershipVerifier();
    outcome = await appVerifier.verify({
      propertyType: property.propertyType as "android_app" | "ios_app",
      packageId: property.domainOrPackage,
      expectedToken: challenge.token,
      evidenceToken: input.appEvidenceToken,
    });
  }

  return db.transaction(async (tx) => {
    const [updatedChallenge] = await tx
      .update(propertyVerificationChallenges)
      .set({
        status: outcome.verified ? "verified" : "failed",
        attemptCount: challenge.attemptCount + 1,
        lastAttemptAt: now,
        verifiedAt: outcome.verified ? now : null,
        failureReason: outcome.verified ? null : (outcome.failureReason ?? "Verification failed"),
      })
      .where(eq(propertyVerificationChallenges.id, challenge.id))
      .returning();

    const [updatedProperty] = await tx
      .update(publisherProperties)
      .set({
        ownershipVerificationStatus: outcome.verified ? "verified" : "failed",
        updatedAt: now,
      })
      .where(eq(publisherProperties.id, propertyId))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: outcome.verified
        ? "publisher.property_ownership_verified"
        : "publisher.property_ownership_failed",
      targetType: "publisher_property",
      targetId: propertyId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        method: challenge.method,
        verified: outcome.verified,
        failureReason: outcome.failureReason,
      },
    });

    return { property: updatedProperty!, challenge: updatedChallenge! };
  });
}

export async function submitPropertyForReview(
  db: Database,
  organizationId: string,
  propertyId: string,
  userId: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PROPERTY_MANAGE);

  const [property] = await db
    .select()
    .from(publisherProperties)
    .where(
      and(
        eq(publisherProperties.id, propertyId),
        eq(publisherProperties.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!property) throw new AuthError("NOT_FOUND", "Property not found", 404);
  if (property.ownershipVerificationStatus !== "verified") {
    throw new AuthError(
      "OWNERSHIP_NOT_VERIFIED",
      "Property ownership must be verified before submitting for review",
      409,
    );
  }
  if (!["draft", "changes_required", "rejected"].includes(property.approvalStatus)) {
    throw new AuthError(
      "INVALID_STATE",
      `Cannot submit property from status ${property.approvalStatus}`,
      409,
    );
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(publisherProperties)
      .set({ approvalStatus: "submitted", updatedAt: new Date() })
      .where(eq(publisherProperties.id, propertyId))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "publisher.property_submitted",
      targetType: "publisher_property",
      targetId: propertyId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {},
    });

    return updated!;
  });
}

export async function updatePropertyRestrictions(
  db: Database,
  organizationId: string,
  propertyId: string,
  userId: string,
  input: UpdateRestrictionsRequest,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PROPERTY_MANAGE);

  const [property] = await db
    .select()
    .from(publisherProperties)
    .where(
      and(
        eq(publisherProperties.id, propertyId),
        eq(publisherProperties.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!property) throw new AuthError("NOT_FOUND", "Property not found", 404);

  const mergedCategories = input.sensitiveCategoriesBlocked
    ? Array.from(new Set([...input.blockedCategories, ...SENSITIVE_AD_CATEGORIES]))
    : Array.from(new Set(input.blockedCategories));

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(propertyRestrictions)
      .set({
        blockedCategories: mergedCategories,
        blockedAdvertiserOrgIds: Array.from(new Set(input.blockedAdvertiserOrgIds)),
        ...(input.allowedFormats ? { allowedFormats: input.allowedFormats } : {}),
        sensitiveCategoriesBlocked: input.sensitiveCategoriesBlocked,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(propertyRestrictions.propertyId, propertyId),
          eq(propertyRestrictions.organizationId, organizationId),
        ),
      )
      .returning();

    await tx
      .update(publisherProperties)
      .set({ configVersion: property.configVersion + 1, updatedAt: new Date() })
      .where(eq(publisherProperties.id, propertyId));

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "publisher.property_restrictions_updated",
      targetType: "publisher_property",
      targetId: propertyId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        blockedCategoriesCount: mergedCategories.length,
        blockedAdvertisersCount: input.blockedAdvertiserOrgIds.length,
      },
    });

    return updated!;
  });
}
