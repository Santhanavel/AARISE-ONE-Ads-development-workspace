import { and, desc, eq } from "drizzle-orm";
import {
  PERMISSIONS,
  type CreateAdUnitRequest,
  type UpdateAdUnitRequest,
  type UpdateRestrictionsRequest,
} from "@aarise/contracts";
import {
  adUnitRestrictions,
  adUnits,
  auditLogs,
  publisherProperties,
  type Database,
} from "@aarise/database";
import {
  AuthError,
  getOrgMembership,
  requireOrgPermission,
  type RequestContext,
} from "@aarise/auth";

export async function listAdUnits(db: Database, organizationId: string, userId: string) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  return db
    .select()
    .from(adUnits)
    .where(eq(adUnits.organizationId, organizationId))
    .orderBy(desc(adUnits.createdAt));
}

export async function createAdUnit(
  db: Database,
  organizationId: string,
  userId: string,
  input: CreateAdUnitRequest,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PLACEMENT_MANAGE);

  const [property] = await db
    .select()
    .from(publisherProperties)
    .where(
      and(
        eq(publisherProperties.id, input.propertyId),
        eq(publisherProperties.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!property) {
    throw new AuthError("NOT_FOUND", "Property not found in this organization", 404);
  }
  if (property.approvalStatus !== "approved") {
    throw new AuthError(
      "PROPERTY_NOT_APPROVED",
      "Ad units can only be created under an approved publisher property",
      409,
    );
  }

  return db.transaction(async (tx) => {
    const [unit] = await tx
      .insert(adUnits)
      .values({
        propertyId: property.id,
        organizationId,
        name: input.name,
        placementType: input.placementType,
        supportedFormats: input.supportedFormats,
        width: input.width,
        height: input.height,
        isResponsive: input.isResponsive,
        deviceTargets: input.deviceTargets,
        label: input.label,
        description: input.description ?? null,
        testModeEnabled: input.testModeEnabled,
        approvalStatus: "draft",
        isActive: false,
        configVersion: 1,
        createdBy: userId,
      })
      .returning();

    if (!unit) throw new Error("Failed to create ad unit");

    await tx.insert(adUnitRestrictions).values({
      adUnitId: unit.id,
      organizationId,
      blockedCategories: [],
      blockedAdvertiserOrgIds: [],
      allowedFormats: input.supportedFormats,
      updatedBy: userId,
    });

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "publisher.ad_unit_created",
      targetType: "ad_unit",
      targetId: unit.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { propertyId: property.id, placementType: unit.placementType },
    });

    return unit;
  });
}

export async function updateAdUnit(
  db: Database,
  organizationId: string,
  adUnitId: string,
  userId: string,
  input: UpdateAdUnitRequest,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PLACEMENT_MANAGE);

  const [existing] = await db
    .select()
    .from(adUnits)
    .where(and(eq(adUnits.id, adUnitId), eq(adUnits.organizationId, organizationId)))
    .limit(1);

  if (!existing) throw new AuthError("NOT_FOUND", "Ad unit not found", 404);
  if (existing.approvalStatus === "archived") {
    throw new AuthError("INVALID_STATE", "Archived ad units cannot be edited", 409);
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(adUnits)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.placementType !== undefined ? { placementType: input.placementType } : {}),
        ...(input.supportedFormats !== undefined
          ? { supportedFormats: input.supportedFormats }
          : {}),
        ...(input.width !== undefined ? { width: input.width } : {}),
        ...(input.height !== undefined ? { height: input.height } : {}),
        ...(input.isResponsive !== undefined ? { isResponsive: input.isResponsive } : {}),
        ...(input.deviceTargets !== undefined ? { deviceTargets: input.deviceTargets } : {}),
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.testModeEnabled !== undefined
          ? { testModeEnabled: input.testModeEnabled }
          : {}),
        approvalStatus: "draft",
        isActive: false,
        configVersion: existing.configVersion + 1,
        updatedAt: new Date(),
      })
      .where(eq(adUnits.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "publisher.ad_unit_updated",
      targetType: "ad_unit",
      targetId: existing.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { configVersion: existing.configVersion + 1 },
    });

    return updated!;
  });
}

export async function duplicateAdUnit(
  db: Database,
  organizationId: string,
  adUnitId: string,
  userId: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PLACEMENT_MANAGE);

  const [existing] = await db
    .select()
    .from(adUnits)
    .where(and(eq(adUnits.id, adUnitId), eq(adUnits.organizationId, organizationId)))
    .limit(1);

  if (!existing) throw new AuthError("NOT_FOUND", "Ad unit not found", 404);

  return createAdUnit(
    db,
    organizationId,
    userId,
    {
      propertyId: existing.propertyId,
      name: `${existing.name} (Copy)`.slice(0, 120),
      placementType: existing.placementType as CreateAdUnitRequest["placementType"],
      supportedFormats: existing.supportedFormats,
      width: existing.width,
      height: existing.height,
      isResponsive: existing.isResponsive,
      deviceTargets: existing.deviceTargets as CreateAdUnitRequest["deviceTargets"],
      label: existing.label as CreateAdUnitRequest["label"],
      description: existing.description ?? undefined,
      testModeEnabled: true,
    },
    ctx,
  );
}

export async function archiveAdUnit(
  db: Database,
  organizationId: string,
  adUnitId: string,
  userId: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PLACEMENT_MANAGE);

  const [existing] = await db
    .select()
    .from(adUnits)
    .where(and(eq(adUnits.id, adUnitId), eq(adUnits.organizationId, organizationId)))
    .limit(1);

  if (!existing) throw new AuthError("NOT_FOUND", "Ad unit not found", 404);

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(adUnits)
      .set({ approvalStatus: "archived", isActive: false, updatedAt: new Date() })
      .where(eq(adUnits.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "publisher.ad_unit_archived",
      targetType: "ad_unit",
      targetId: existing.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {},
    });

    return updated!;
  });
}

export async function submitAdUnit(
  db: Database,
  organizationId: string,
  adUnitId: string,
  userId: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PLACEMENT_MANAGE);

  const [existing] = await db
    .select()
    .from(adUnits)
    .where(and(eq(adUnits.id, adUnitId), eq(adUnits.organizationId, organizationId)))
    .limit(1);

  if (!existing) throw new AuthError("NOT_FOUND", "Ad unit not found", 404);
  if (!["draft", "rejected"].includes(existing.approvalStatus)) {
    throw new AuthError(
      "INVALID_STATE",
      `Cannot submit ad unit from status ${existing.approvalStatus}`,
      409,
    );
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(adUnits)
      .set({ approvalStatus: "submitted", updatedAt: new Date() })
      .where(eq(adUnits.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "publisher.ad_unit_submitted",
      targetType: "ad_unit",
      targetId: existing.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {},
    });

    return updated!;
  });
}

export async function updateAdUnitRestrictions(
  db: Database,
  organizationId: string,
  adUnitId: string,
  userId: string,
  input: UpdateRestrictionsRequest,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PLACEMENT_MANAGE);

  const [existing] = await db
    .select()
    .from(adUnits)
    .where(and(eq(adUnits.id, adUnitId), eq(adUnits.organizationId, organizationId)))
    .limit(1);

  if (!existing) throw new AuthError("NOT_FOUND", "Ad unit not found", 404);

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(adUnitRestrictions)
      .set({
        blockedCategories: Array.from(new Set(input.blockedCategories)),
        blockedAdvertiserOrgIds: Array.from(new Set(input.blockedAdvertiserOrgIds)),
        ...(input.allowedFormats ? { allowedFormats: input.allowedFormats } : {}),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(adUnitRestrictions.adUnitId, adUnitId),
          eq(adUnitRestrictions.organizationId, organizationId),
        ),
      )
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "publisher.ad_unit_restrictions_updated",
      targetType: "ad_unit",
      targetId: adUnitId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        blockedCategoriesCount: input.blockedCategories.length,
        blockedAdvertisersCount: input.blockedAdvertiserOrgIds.length,
      },
    });

    return updated!;
  });
}
