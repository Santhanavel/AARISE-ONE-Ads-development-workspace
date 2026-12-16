import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import {
  PERMISSIONS,
  type CreateCreativeRequest,
  type CreateCreativeVersionRequest,
} from "@aarise/contracts";
import {
  auditLogs,
  campaigns,
  creativeAssets,
  creatives,
  creativeVersions,
  moderationReviews,
  type Database,
} from "@aarise/database";
import {
  validateCreativeMediaUpload,
  validateDestinationUrl,
  type MalwareScanner,
  type ObjectStorageAdapter,
} from "@aarise/domain";
import {
  AuthError,
  getOrgMembership,
  requireOrgPermission,
  type RequestContext,
} from "@aarise/auth";

export async function uploadCreativeAsset(
  db: Database,
  organizationId: string,
  userId: string,
  file: { fileName: string; mimeType?: string; buffer: Buffer },
  storage: ObjectStorageAdapter,
  scanner: MalwareScanner,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_CREATIVE_MANAGE);

  let validated;
  try {
    validated = validateCreativeMediaUpload(file.buffer, file.mimeType);
  } catch (err) {
    throw new AuthError(
      "INVALID_ASSET",
      err instanceof Error ? err.message : "Invalid asset upload",
      400,
    );
  }

  const scan = await scanner.scanBuffer(file.buffer);
  if (!scan.clean) {
    throw new AuthError(
      "MALWARE_DETECTED",
      scan.reason ?? "Uploaded asset failed security scan",
      422,
    );
  }

  const assetId = crypto.randomUUID();
  const storageKey = `${organizationId}/${assetId}.${validated.extension}`;
  await storage.putObject(storageKey, file.buffer);

  return db.transaction(async (tx) => {
    const [asset] = await tx
      .insert(creativeAssets)
      .values({
        id: assetId,
        organizationId,
        fileName: file.fileName.slice(0, 255),
        mimeType: validated.mimeType,
        fileSizeBytes: validated.fileSizeBytes,
        width: validated.width,
        height: validated.height,
        storageKey,
        checksumSha256: validated.checksumSha256,
        scanStatus: scan.status,
        uploadedBy: userId,
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "creative.asset_uploaded",
      targetType: "creative_asset",
      targetId: assetId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        mimeType: validated.mimeType,
        width: validated.width,
        height: validated.height,
        fileSizeBytes: validated.fileSizeBytes,
      },
    });

    return asset!;
  });
}

export async function getCreativeAssetForOrg(
  db: Database,
  organizationId: string,
  assetId: string,
  userId: string,
  storage: ObjectStorageAdapter,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  const [asset] = await db
    .select()
    .from(creativeAssets)
    .where(and(eq(creativeAssets.id, assetId), eq(creativeAssets.organizationId, organizationId)))
    .limit(1);

  if (!asset) {
    throw new AuthError("NOT_FOUND", "Creative asset not found", 404);
  }

  const data = await storage.getObject(asset.storageKey);
  return { asset, data };
}

function computeCreativeChecksum(input: {
  headline: string;
  body: string;
  ctaText: string;
  destinationUrl: string;
  assetId?: string | null;
}): string {
  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        headline: input.headline,
        body: input.body,
        ctaText: input.ctaText,
        destinationUrl: input.destinationUrl,
        assetId: input.assetId ?? null,
      }),
    )
    .digest("hex");
}

export async function listCreatives(db: Database, organizationId: string, userId: string) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  const rows = await db
    .select()
    .from(creatives)
    .where(eq(creatives.organizationId, organizationId))
    .orderBy(desc(creatives.createdAt));

  const versions = await db
    .select()
    .from(creativeVersions)
    .where(eq(creativeVersions.organizationId, organizationId))
    .orderBy(desc(creativeVersions.versionNumber));

  return rows.map((c) => ({
    ...c,
    latestVersion: versions.find((v) => v.creativeId === c.id && v.versionNumber === c.currentVersion) ?? null,
    versions: versions.filter((v) => v.creativeId === c.id),
  }));
}

export async function createCreative(
  db: Database,
  organizationId: string,
  userId: string,
  input: CreateCreativeRequest,
  ctx: RequestContext,
  options?: { allowLocalDevDestination?: boolean },
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_CREATIVE_MANAGE);

  try {
    validateDestinationUrl(input.destinationUrl, options);
  } catch (err) {
    throw new AuthError(
      "UNSAFE_DESTINATION",
      err instanceof Error ? err.message : "Invalid destination URL",
      400,
    );
  }

  // Verify campaign belongs to this organization
  const [campaign] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(eq(campaigns.id, input.campaignId), eq(campaigns.organizationId, organizationId)))
    .limit(1);

  if (!campaign) {
    throw new AuthError("NOT_FOUND", "Campaign not found in this organization", 404);
  }

  // Verify asset belongs to this organization if provided
  if (input.assetId) {
    const [asset] = await db
      .select({ id: creativeAssets.id })
      .from(creativeAssets)
      .where(
        and(
          eq(creativeAssets.id, input.assetId),
          eq(creativeAssets.organizationId, organizationId),
        ),
      )
      .limit(1);
    if (!asset) {
      throw new AuthError("NOT_FOUND", "Creative asset not found in this organization", 404);
    }
  }

  const checksum = computeCreativeChecksum(input);

  return db.transaction(async (tx) => {
    const [creative] = await tx
      .insert(creatives)
      .values({
        organizationId,
        campaignId: input.campaignId,
        name: input.name,
        format: input.format,
        approvalStatus: "draft",
        currentVersion: 1,
        createdBy: userId,
      })
      .returning();

    if (!creative) throw new Error("Failed to create creative");

    const [version] = await tx
      .insert(creativeVersions)
      .values({
        creativeId: creative.id,
        organizationId,
        versionNumber: 1,
        headline: input.headline,
        body: input.body,
        ctaText: input.ctaText,
        destinationUrl: input.destinationUrl,
        assetId: input.assetId ?? null,
        checksumSha256: checksum,
        approvalStatus: "draft",
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "creative.created",
      targetType: "creative",
      targetId: creative.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { format: creative.format, campaignId: creative.campaignId },
    });

    return { creative, version: version! };
  });
}

export async function createCreativeVersion(
  db: Database,
  organizationId: string,
  creativeId: string,
  userId: string,
  input: CreateCreativeVersionRequest,
  ctx: RequestContext,
  options?: { allowLocalDevDestination?: boolean },
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_CREATIVE_MANAGE);

  try {
    validateDestinationUrl(input.destinationUrl, options);
  } catch (err) {
    throw new AuthError(
      "UNSAFE_DESTINATION",
      err instanceof Error ? err.message : "Invalid destination URL",
      400,
    );
  }

  const [existing] = await db
    .select()
    .from(creatives)
    .where(and(eq(creatives.id, creativeId), eq(creatives.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AuthError("NOT_FOUND", "Creative not found", 404);
  }

  if (existing.format === "image_banner" && !input.assetId) {
    throw new AuthError("VALIDATION_ERROR", "assetId is required for image_banner", 400);
  }

  if (input.assetId) {
    const [asset] = await db
      .select({ id: creativeAssets.id })
      .from(creativeAssets)
      .where(
        and(
          eq(creativeAssets.id, input.assetId),
          eq(creativeAssets.organizationId, organizationId),
        ),
      )
      .limit(1);
    if (!asset) {
      throw new AuthError("NOT_FOUND", "Creative asset not found in this organization", 404);
    }
  }

  const nextVersion = existing.currentVersion + 1;
  const checksum = computeCreativeChecksum(input);

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(creatives)
      .set({
        currentVersion: nextVersion,
        approvalStatus: "draft",
        updatedAt: new Date(),
      })
      .where(eq(creatives.id, existing.id))
      .returning();

    const [version] = await tx
      .insert(creativeVersions)
      .values({
        creativeId: existing.id,
        organizationId,
        versionNumber: nextVersion,
        headline: input.headline,
        body: input.body,
        ctaText: input.ctaText,
        destinationUrl: input.destinationUrl,
        assetId: input.assetId ?? null,
        checksumSha256: checksum,
        approvalStatus: "draft",
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "creative.version_created",
      targetType: "creative",
      targetId: existing.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { versionNumber: nextVersion },
    });

    return { creative: updated!, version: version! };
  });
}

export async function submitCreative(
  db: Database,
  organizationId: string,
  creativeId: string,
  userId: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_CREATIVE_MANAGE);

  const [existing] = await db
    .select()
    .from(creatives)
    .where(and(eq(creatives.id, creativeId), eq(creatives.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AuthError("NOT_FOUND", "Creative not found", 404);
  }
  if (!["draft", "changes_required", "rejected"].includes(existing.approvalStatus)) {
    throw new AuthError(
      "INVALID_STATE",
      `Cannot submit creative from status ${existing.approvalStatus}`,
      409,
    );
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(creatives)
      .set({ approvalStatus: "submitted", updatedAt: new Date() })
      .where(eq(creatives.id, existing.id))
      .returning();

    await tx
      .update(creativeVersions)
      .set({ approvalStatus: "submitted" })
      .where(
        and(
          eq(creativeVersions.creativeId, existing.id),
          eq(creativeVersions.versionNumber, existing.currentVersion),
        ),
      );

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "creative.submitted",
      targetType: "creative",
      targetId: existing.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { versionNumber: existing.currentVersion },
    });

    return updated!;
  });
}

export async function getCreativeModerationHistory(
  db: Database,
  organizationId: string,
  creativeId: string,
  userId: string,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  return db
    .select()
    .from(moderationReviews)
    .where(
      and(
        eq(moderationReviews.entityType, "creative"),
        eq(moderationReviews.entityId, creativeId),
        eq(moderationReviews.organizationId, organizationId),
      ),
    )
    .orderBy(desc(moderationReviews.createdAt));
}
