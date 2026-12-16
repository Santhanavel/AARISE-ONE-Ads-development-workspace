import crypto from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  CapiConversionRequestSchema,
  CreateConversionPixelSchema,
  PERMISSIONS,
  PixelConversionRequestSchema,
  PROHIBITED_PLACEMENT_CONTEXTS,
  UpdateConversionPixelSchema,
  type CapiConversionRequest,
  type ConsentBasis,
  type CreateConversionPixelRequest,
  type PlacementContext,
  type PixelConversionRequest,
  type UpdateConversionPixelRequest,
} from "@aarise/contracts";
import {
  adDecisions,
  auditLogs,
  consentRevocations,
  conversionApiKeys,
  conversionEvents,
  conversionPixels,
  conversionReconciliationLogs,
  clickReferences,
  type Database,
} from "@aarise/database";
import {
  AuthError,
  getOrgMembership,
  requireOrgPermission,
  requireStaffPermission,
  type RequestContext,
} from "@aarise/auth";

async function assertAdvertiserOrgPermission(
  db: Database,
  advertiserOrgId: string,
  userId: string,
  permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS],
): Promise<void> {
  const membership = await getOrgMembership(db, advertiserOrgId, userId);
  requireOrgPermission(membership, permission);
}

const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const MAX_INGESTION_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// =============================================================================
// 1. Consent Token Signing, Verification & Withdrawal
// =============================================================================

export interface ConsentTokenClaims {
  advertiserOrgId: string;
  pixelId: string;
  purpose: "conversion_measurement";
  consentVersion: string;
  status: "granted";
  subjectId: string;
  iat: number;
  exp: number;
}

export function signConsentToken(claims: ConsentTokenClaims, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `c1.${payload}.${sig}`;
}

export function verifyConsentToken(
  token: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): ConsentTokenClaims {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "c1") {
    throw new AuthError("CONSENT_REQUIRED", "Invalid consent token format", 403);
  }
  const [, payload, sig] = parts as [string, string, string];
  const expectedSig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  if (!timingSafeHexEqual(sig, expectedSig)) {
    throw new AuthError("CONSENT_REQUIRED", "Invalid consent token signature", 403);
  }
  let claims: ConsentTokenClaims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as ConsentTokenClaims;
  } catch {
    throw new AuthError("CONSENT_REQUIRED", "Malformed consent token payload", 403);
  }
  if (
    claims.purpose !== "conversion_measurement" ||
    claims.status !== "granted" ||
    !claims.subjectId ||
    claims.exp < nowSec
  ) {
    throw new AuthError("CONSENT_REQUIRED", "Consent token expired or invalid", 403);
  }
  return claims;
}

export async function verifyAndEnforceConsent(
  db: Database,
  params: {
    advertiserOrgId: string;
    pixelId: string;
    allowedCapiBases: readonly string[];
    source: "pixel" | "capi";
    consentSecret: string;
    pixelConsentState?: "granted" | "denied";
    consentToken?: string;
    capiSignals?: {
      conversionTrackingAllowed: boolean;
      consentBasis: ConsentBasis;
      consentToken?: string;
      subjectId?: string;
    };
  },
): Promise<{ consentStatus: string; consentBasis: ConsentBasis; consentVersion: string }> {
  if (params.source === "pixel") {
    if (params.pixelConsentState !== "granted" || !params.consentToken) {
      throw new AuthError("CONSENT_REQUIRED", "Verifiable user consent is required", 403);
    }
    const claims = verifyConsentToken(params.consentToken, params.consentSecret);
    if (claims.advertiserOrgId !== params.advertiserOrgId || claims.pixelId !== params.pixelId) {
      throw new AuthError("CONSENT_REQUIRED", "Consent token scope mismatch", 403);
    }
    const subjectHash = sha256Hex(claims.subjectId);
    const [revoked] = await db
      .select({ id: consentRevocations.id })
      .from(consentRevocations)
      .where(
        and(
          eq(consentRevocations.advertiserOrgId, params.advertiserOrgId),
          eq(consentRevocations.pixelId, params.pixelId),
          eq(consentRevocations.subjectHash, subjectHash),
        ),
      )
      .limit(1);
    if (revoked) {
      throw new AuthError("CONSENT_REQUIRED", "Consent has been withdrawn", 403);
    }
    return {
      consentStatus: "granted",
      consentBasis: "opt_in",
      consentVersion: claims.consentVersion,
    };
  }

  // CAPI consent enforcement
  const signals = params.capiSignals;
  if (!signals || !signals.conversionTrackingAllowed) {
    throw new AuthError("CONSENT_REQUIRED", "Conversion tracking consent is not granted", 403);
  }

  if (signals.consentBasis === "opt_in") {
    if (!signals.consentToken) {
      throw new AuthError("CONSENT_REQUIRED", "opt_in basis requires verifiable consentToken", 403);
    }
    const claims = verifyConsentToken(signals.consentToken, params.consentSecret);
    if (claims.advertiserOrgId !== params.advertiserOrgId || claims.pixelId !== params.pixelId) {
      throw new AuthError("CONSENT_REQUIRED", "Consent token scope mismatch", 403);
    }
    const subjectHash = sha256Hex(claims.subjectId);
    const [revoked] = await db
      .select({ id: consentRevocations.id })
      .from(consentRevocations)
      .where(
        and(
          eq(consentRevocations.advertiserOrgId, params.advertiserOrgId),
          eq(consentRevocations.pixelId, params.pixelId),
          eq(consentRevocations.subjectHash, subjectHash),
        ),
      )
      .limit(1);
    if (revoked) {
      throw new AuthError("CONSENT_REQUIRED", "Consent has been withdrawn", 403);
    }
    return {
      consentStatus: "granted",
      consentBasis: "opt_in",
      consentVersion: claims.consentVersion,
    };
  }

  // legitimate_interest or contractual: only allowed if explicitly configured on the Pixel
  if (!params.allowedCapiBases.includes(signals.consentBasis)) {
    throw new AuthError(
      "CONSENT_REQUIRED",
      `Consent basis '${signals.consentBasis}' is not approved for this Pixel`,
      403,
    );
  }

  if (signals.subjectId) {
    const subjectHash = sha256Hex(signals.subjectId);
    const [revoked] = await db
      .select({ id: consentRevocations.id })
      .from(consentRevocations)
      .where(
        and(
          eq(consentRevocations.advertiserOrgId, params.advertiserOrgId),
          eq(consentRevocations.pixelId, params.pixelId),
          eq(consentRevocations.subjectHash, subjectHash),
        ),
      )
      .limit(1);
    if (revoked) {
      throw new AuthError("CONSENT_REQUIRED", "Consent has been withdrawn", 403);
    }
  }

  return {
    consentStatus: "granted",
    consentBasis: signals.consentBasis,
    consentVersion: "platform-configured-v1",
  };
}

export async function withdrawConsent(
  db: Database,
  params: {
    advertiserOrgId: string;
    pixelId: string;
    subjectId: string;
    reason?: string;
    actorUserId?: string;
    ctx: RequestContext;
  },
) {
  const subjectHash = sha256Hex(params.subjectId);
  await db
    .insert(consentRevocations)
    .values({
      advertiserOrgId: params.advertiserOrgId,
      pixelId: params.pixelId,
      subjectHash,
      reason: params.reason ?? "user_withdrawn",
    })
    .onConflictDoNothing();

  await db.insert(auditLogs).values({
    actorUserId: params.actorUserId ?? null,
    organizationId: params.advertiserOrgId,
    action: "conversion.consent.withdrawn",
    targetType: "conversion_pixel",
    targetId: params.pixelId,
    requestId: params.ctx.requestId,
    metadata: { subjectHashPrefix: subjectHash.slice(0, 12), reason: params.reason ?? "user_withdrawn" },
  });

  return { withdrawn: true };
}

// =============================================================================
// 2. Opaque 256-bit Click Reference System
// =============================================================================

export async function issueClickReference(
  db: Database,
  params: {
    deliveryId: string;
    campaignId: string;
    creativeId: string;
    adUnitId: string;
    advertiserOrgId: string;
    placementContext?: PlacementContext;
    isTest: boolean;
    attributionDays?: number;
  },
): Promise<{ aariseRef: string; expiresAt: string }> {
  const context = params.placementContext ?? "general";
  if (PROHIBITED_PLACEMENT_CONTEXTS.includes(context)) {
    throw new AuthError("FORBIDDEN", "Cannot issue click reference for prohibited context", 403);
  }

  const [decision] = await db
    .select()
    .from(adDecisions)
    .where(eq(adDecisions.deliveryId, params.deliveryId))
    .limit(1);

  if (
    !decision ||
    (decision.decision !== "filled" && decision.decision !== "house_ad") ||
    decision.campaignId !== params.campaignId ||
    decision.creativeId !== params.creativeId ||
    decision.adUnitId !== params.adUnitId
  ) {
    throw new AuthError("INVALID_DELIVERY_CONTEXT", "Delivery decision is not eligible for click reference", 400);
  }

  const rawRef = `ref_${crypto.randomBytes(32).toString("base64url")}`;
  const refHash = sha256Hex(rawRef);
  const days = Math.min(Math.max(params.attributionDays ?? 7, 1), 30);
  const clickedAt = new Date();
  const expiresAt = new Date(clickedAt.getTime() + days * 24 * 60 * 60 * 1000);

  await db.insert(clickReferences).values({
    refHash,
    deliveryId: params.deliveryId,
    campaignId: params.campaignId,
    creativeId: params.creativeId,
    adUnitId: params.adUnitId,
    advertiserOrgId: params.advertiserOrgId,
    placementContext: context,
    isTest: params.isTest,
    clickedAt,
    expiresAt,
  });

  return { aariseRef: rawRef, expiresAt: expiresAt.toISOString() };
}

export async function revokeClickReference(
  db: Database,
  params: { aariseRef: string; advertiserOrgId: string },
): Promise<void> {
  const refHash = sha256Hex(params.aariseRef);
  await db
    .update(clickReferences)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(clickReferences.refHash, refHash),
        eq(clickReferences.advertiserOrgId, params.advertiserOrgId),
      ),
    );
}

// =============================================================================
// 3. Pixel & CAPI Credential Management (Advertiser-Scoped)
// =============================================================================

export async function createConversionPixel(
  db: Database,
  advertiserOrgId: string,
  actorUserId: string,
  input: CreateConversionPixelRequest,
  ctx: RequestContext,
) {
  await assertAdvertiserOrgPermission(db, advertiserOrgId, actorUserId, PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE);
  const parsed = CreateConversionPixelSchema.parse(input);

  const [pixel] = await db
    .insert(conversionPixels)
    .values({
      advertiserOrgId,
      name: parsed.name,
      allowedOrigins: parsed.allowedOrigins,
      clickAttributionDays: parsed.clickAttributionDays,
      allowedCapiBases: parsed.allowedCapiBases,
      status: "active",
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUserId,
    organizationId: advertiserOrgId,
    action: "conversion.pixel.created",
    targetType: "conversion_pixel",
    targetId: pixel!.id,
    requestId: ctx.requestId,
    metadata: { name: pixel!.name },
  });

  return pixel!;
}

export async function updateConversionPixel(
  db: Database,
  advertiserOrgId: string,
  pixelId: string,
  actorUserId: string,
  input: UpdateConversionPixelRequest,
  ctx: RequestContext,
) {
  await assertAdvertiserOrgPermission(db, advertiserOrgId, actorUserId, PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE);
  const parsed = UpdateConversionPixelSchema.parse(input);

  const [updated] = await db
    .update(conversionPixels)
    .set({
      ...(parsed.status ? { status: parsed.status } : {}),
      ...(parsed.allowedOrigins ? { allowedOrigins: parsed.allowedOrigins } : {}),
      ...(parsed.clickAttributionDays ? { clickAttributionDays: parsed.clickAttributionDays } : {}),
      updatedAt: new Date(),
    })
    .where(
      and(eq(conversionPixels.id, pixelId), eq(conversionPixels.advertiserOrgId, advertiserOrgId)),
    )
    .returning();

  if (!updated) throw new AuthError("NOT_FOUND", "Conversion pixel not found", 404);

  await db.insert(auditLogs).values({
    actorUserId,
    organizationId: advertiserOrgId,
    action: "conversion.pixel.updated",
    targetType: "conversion_pixel",
    targetId: pixelId,
    requestId: ctx.requestId,
    metadata: { updates: parsed },
  });

  return updated;
}

export async function createCapiKey(
  db: Database,
  advertiserOrgId: string,
  pixelId: string,
  actorUserId: string,
  ctx: RequestContext,
) {
  await assertAdvertiserOrgPermission(db, advertiserOrgId, actorUserId, PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE);

  const [pixel] = await db
    .select()
    .from(conversionPixels)
    .where(
      and(eq(conversionPixels.id, pixelId), eq(conversionPixels.advertiserOrgId, advertiserOrgId)),
    )
    .limit(1);
  if (!pixel) throw new AuthError("NOT_FOUND", "Conversion pixel not found", 404);

  const rawSecret = `aar_capi_${crypto.randomBytes(24).toString("base64url")}`;
  const keyPrefix = rawSecret.slice(0, 14);
  const keyHash = sha256Hex(rawSecret);

  const [keyRow] = await db
    .insert(conversionApiKeys)
    .values({
      advertiserOrgId,
      pixelId,
      keyPrefix,
      keyHash,
      status: "active",
    })
    .returning({
      id: conversionApiKeys.id,
      advertiserOrgId: conversionApiKeys.advertiserOrgId,
      pixelId: conversionApiKeys.pixelId,
      keyPrefix: conversionApiKeys.keyPrefix,
      status: conversionApiKeys.status,
      createdAt: conversionApiKeys.createdAt,
    });

  await db.insert(auditLogs).values({
    actorUserId,
    organizationId: advertiserOrgId,
    action: "conversion.capi_key.created",
    targetType: "conversion_api_key",
    targetId: keyRow!.id,
    requestId: ctx.requestId,
    metadata: { pixelId, keyPrefix },
  });

  return { credential: keyRow!, rawSecret };
}

export async function revokeCapiKey(
  db: Database,
  advertiserOrgId: string,
  keyId: string,
  actorUserId: string,
  ctx: RequestContext,
) {
  await assertAdvertiserOrgPermission(db, advertiserOrgId, actorUserId, PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE);

  const [revoked] = await db
    .update(conversionApiKeys)
    .set({ status: "revoked", revokedAt: new Date() })
    .where(
      and(
        eq(conversionApiKeys.id, keyId),
        eq(conversionApiKeys.advertiserOrgId, advertiserOrgId),
      ),
    )
    .returning({
      id: conversionApiKeys.id,
      keyPrefix: conversionApiKeys.keyPrefix,
      status: conversionApiKeys.status,
      revokedAt: conversionApiKeys.revokedAt,
    });

  if (!revoked) throw new AuthError("NOT_FOUND", "API key not found", 404);

  await db.insert(auditLogs).values({
    actorUserId,
    organizationId: advertiserOrgId,
    action: "conversion.capi_key.revoked",
    targetType: "conversion_api_key",
    targetId: keyId,
    requestId: ctx.requestId,
    metadata: { keyPrefix: revoked.keyPrefix },
  });

  return revoked;
}

export async function rotateCapiKey(
  db: Database,
  advertiserOrgId: string,
  keyId: string,
  actorUserId: string,
  ctx: RequestContext,
) {
  await assertAdvertiserOrgPermission(db, advertiserOrgId, actorUserId, PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE);

  const [existing] = await db
    .select()
    .from(conversionApiKeys)
    .where(
      and(
        eq(conversionApiKeys.id, keyId),
        eq(conversionApiKeys.advertiserOrgId, advertiserOrgId),
      ),
    )
    .limit(1);
  if (!existing) throw new AuthError("NOT_FOUND", "API key not found", 404);

  await revokeCapiKey(db, advertiserOrgId, keyId, actorUserId, ctx);
  return createCapiKey(db, advertiserOrgId, existing.pixelId, actorUserId, ctx);
}

export async function authenticateCapiKey(
  db: Database,
  rawSecret: string,
  pixelId: string,
): Promise<{ keyId: string; advertiserOrgId: string }> {
  const keyHash = sha256Hex(rawSecret);
  const [keyRow] = await db
    .select()
    .from(conversionApiKeys)
    .where(eq(conversionApiKeys.keyHash, keyHash))
    .limit(1);

  if (
    !keyRow ||
    !timingSafeHexEqual(keyRow.keyHash, keyHash) ||
    keyRow.status !== "active" ||
    keyRow.revokedAt !== null ||
    keyRow.pixelId !== pixelId ||
    (keyRow.expiresAt && keyRow.expiresAt.getTime() < Date.now())
  ) {
    throw new AuthError("UNAUTHORIZED", "Invalid or revoked CAPI credential", 401);
  }

  await db
    .update(conversionApiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(conversionApiKeys.id, keyRow.id));

  return { keyId: keyRow.id, advertiserOrgId: keyRow.advertiserOrgId };
}

// =============================================================================
// 4. Conversion Ingestion, Attribution & Reconciliation
// =============================================================================

export interface ConversionIngestResult {
  status: "attributed" | "unattributed" | "duplicate" | "reconciled";
  deduplicated: boolean;
  conversionId: string;
  attributionStatus: "attributed" | "unattributed" | "rejected";
  validationStatus: string;
}

export async function ingestPixelConversion(
  db: Database,
  rawInput: PixelConversionRequest,
  consentSecret: string,
  requestOrigin?: string | null,
): Promise<ConversionIngestResult> {
  const input = PixelConversionRequestSchema.parse(rawInput);

  const [pixel] = await db
    .select()
    .from(conversionPixels)
    .where(eq(conversionPixels.id, input.pixelId))
    .limit(1);

  if (!pixel || pixel.status !== "active") {
    throw new AuthError("NOT_FOUND", "Active conversion pixel not found", 404);
  }

  if (
    requestOrigin &&
    pixel.allowedOrigins.length > 0 &&
    !pixel.allowedOrigins.includes(requestOrigin)
  ) {
    throw new AuthError("ORIGIN_NOT_ALLOWED", "Request origin is not in pixel allowlist", 403);
  }

  const consent = await verifyAndEnforceConsent(db, {
    advertiserOrgId: pixel.advertiserOrgId,
    pixelId: pixel.id,
    allowedCapiBases: pixel.allowedCapiBases,
    source: "pixel",
    consentSecret,
    pixelConsentState: input.consentState,
    consentToken: input.consentToken,
  });

  return processValidatedConversion(db, {
    advertiserOrgId: pixel.advertiserOrgId,
    pixel,
    source: "pixel",
    eventId: input.eventId,
    eventName: input.eventName,
    aariseRef: input.aariseRef,
    eventTimestamp: input.eventTimestamp,
    valueMinor: input.valueMinor ?? 0,
    currency: input.currency ?? "INR",
    isTest: input.isTest,
    consent,
  });
}

export async function ingestCapiConversion(
  db: Database,
  rawSecret: string,
  rawInput: CapiConversionRequest,
  consentSecret: string,
): Promise<ConversionIngestResult> {
  const input = CapiConversionRequestSchema.parse(rawInput);
  const auth = await authenticateCapiKey(db, rawSecret, input.pixelId);

  const [pixel] = await db
    .select()
    .from(conversionPixels)
    .where(
      and(
        eq(conversionPixels.id, input.pixelId),
        eq(conversionPixels.advertiserOrgId, auth.advertiserOrgId),
      ),
    )
    .limit(1);

  if (!pixel || pixel.status !== "active") {
    throw new AuthError("NOT_FOUND", "Active conversion pixel not found", 404);
  }

  const consent = await verifyAndEnforceConsent(db, {
    advertiserOrgId: pixel.advertiserOrgId,
    pixelId: pixel.id,
    allowedCapiBases: pixel.allowedCapiBases,
    source: "capi",
    consentSecret,
    capiSignals: input.consentSignals,
  });

  return processValidatedConversion(db, {
    advertiserOrgId: pixel.advertiserOrgId,
    pixel,
    source: "capi",
    eventId: input.eventId,
    eventName: input.eventName,
    aariseRef: input.aariseRef,
    eventTimestamp: input.eventTimestamp,
    valueMinor: input.valueMinor ?? 0,
    currency: input.currency ?? "INR",
    isTest: input.isTest,
    consent,
  });
}

async function processValidatedConversion(
  db: Database,
  params: {
    advertiserOrgId: string;
    pixel: typeof conversionPixels.$inferSelect;
    source: "pixel" | "capi";
    eventId: string;
    eventName: string;
    aariseRef?: string;
    eventTimestamp: string;
    valueMinor: number;
    currency: string;
    isTest: boolean;
    consent: { consentStatus: string; consentBasis: ConsentBasis; consentVersion: string };
  },
): Promise<ConversionIngestResult> {
  const now = new Date();
  const eventTime = new Date(params.eventTimestamp);
  if (
    Number.isNaN(eventTime.getTime()) ||
    eventTime.getTime() > now.getTime() + MAX_CLOCK_SKEW_MS ||
    now.getTime() - eventTime.getTime() > MAX_INGESTION_AGE_MS
  ) {
    throw new AuthError("INVALID_EVENT_TIMESTAMP", "Event timestamp outside accepted window", 400);
  }

  let clickRefRow: typeof clickReferences.$inferSelect | null = null;
  let attributionStatus: "attributed" | "unattributed" = "unattributed";
  let validationStatus: "attributed" | "unattributed" = "unattributed";

  if (params.aariseRef) {
    const refHash = sha256Hex(params.aariseRef);
    const [found] = await db
      .select()
      .from(clickReferences)
      .where(eq(clickReferences.refHash, refHash))
      .limit(1);

    if (!found) {
      throw new AuthError("INVALID_CLICK_REFERENCE", "Unknown click reference", 400);
    }
    if (found.advertiserOrgId !== params.advertiserOrgId) {
      throw new AuthError("FORBIDDEN", "Click reference belongs to another advertiser", 403);
    }
    if (found.revokedAt !== null || found.expiresAt.getTime() < now.getTime()) {
      throw new AuthError("EXPIRED_CLICK_REFERENCE", "Click reference is expired or revoked", 400);
    }
    if (PROHIBITED_PLACEMENT_CONTEXTS.includes(found.placementContext as PlacementContext)) {
      throw new AuthError("FORBIDDEN", "Click reference came from a prohibited zone", 403);
    }

    const windowEndMs =
      found.clickedAt.getTime() + params.pixel.clickAttributionDays * 24 * 60 * 60 * 1000;
    if (eventTime.getTime() < found.clickedAt.getTime() || eventTime.getTime() > windowEndMs) {
      throw new AuthError(
        "OUTSIDE_ATTRIBUTION_WINDOW",
        "Conversion event timestamp is outside click-through attribution window",
        400,
      );
    }

    clickRefRow = found;
    attributionStatus = "attributed";
    validationStatus = "attributed";
  }

  const outcome = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(conversionEvents)
      .values({
        advertiserOrgId: params.advertiserOrgId,
        pixelId: params.pixel.id,
        eventId: params.eventId,
        eventName: params.eventName,
        initialSource: params.source,
        reconciledSources: [params.source],
        verifiedByCapi: params.source === "capi",
        valueMinor: params.valueMinor,
        currency: params.currency,
        consentStatus: params.consent.consentStatus,
        consentBasis: params.consent.consentBasis,
        consentVersion: params.consent.consentVersion,
        clickReferenceId: clickRefRow?.id ?? null,
        deliveryId: clickRefRow?.deliveryId ?? null,
        campaignId: clickRefRow?.campaignId ?? null,
        validationStatus,
        attributionStatus,
        isTest: params.isTest,
        eventTimestamp: eventTime,
        reconciledAt: params.source === "capi" ? now : null,
      })
      .onConflictDoNothing({
        target: [
          conversionEvents.advertiserOrgId,
          conversionEvents.pixelId,
          conversionEvents.eventId,
        ],
      })
      .returning();

    if (inserted.length > 0) {
      const created = inserted[0]!;
      await tx.insert(conversionReconciliationLogs).values({
        conversionEventId: created.id,
        advertiserOrgId: params.advertiserOrgId,
        action: "created",
        previousState: null,
        newState: {
          source: params.source,
          validationStatus: created.validationStatus,
          attributionStatus: created.attributionStatus,
          valueMinor: created.valueMinor,
        },
        reasonCode: attributionStatus === "attributed" ? "CLICK_ATTRIBUTED" : "UNATTRIBUTED_EVENT",
        source: params.source,
      });

      await tx
        .update(conversionPixels)
        .set({ lastActivityAt: now, updatedAt: now })
        .where(eq(conversionPixels.id, params.pixel.id));

      return {
        status: attributionStatus,
        deduplicated: false,
        conversionId: created.id,
        attributionStatus: created.attributionStatus as "attributed" | "unattributed",
        validationStatus: created.validationStatus,
      } satisfies ConversionIngestResult;
    }

    // Conflict: lock existing record and reconcile if CAPI enrichment is needed
    const [existing] = await tx
      .select()
      .from(conversionEvents)
      .where(
        and(
          eq(conversionEvents.advertiserOrgId, params.advertiserOrgId),
          eq(conversionEvents.pixelId, params.pixel.id),
          eq(conversionEvents.eventId, params.eventId),
        ),
      )
      .for("update")
      .limit(1);

    if (!existing) {
      throw new AuthError("CONFLICT", "Concurrent conversion lookup failed", 409);
    }

    if (params.source === "capi" && !existing.verifiedByCapi) {
      const nextSources = Array.from(new Set([...existing.reconciledSources, "capi"]));
      const nextValue = params.valueMinor > 0 ? params.valueMinor : existing.valueMinor;
      const nextAttr =
        existing.attributionStatus === "unattributed" && clickRefRow
          ? "attributed"
          : existing.attributionStatus;
      const nextValStatus =
        existing.attributionStatus === "unattributed" && clickRefRow
          ? "attributed"
          : existing.validationStatus;

      const [updated] = await tx
        .update(conversionEvents)
        .set({
          verifiedByCapi: true,
          reconciledSources: nextSources,
          valueMinor: nextValue,
          currency: params.currency,
          clickReferenceId: existing.clickReferenceId ?? clickRefRow?.id ?? null,
          deliveryId: existing.deliveryId ?? clickRefRow?.deliveryId ?? null,
          campaignId: existing.campaignId ?? clickRefRow?.campaignId ?? null,
          attributionStatus: nextAttr,
          validationStatus: nextValStatus,
          reconciledAt: now,
        })
        .where(eq(conversionEvents.id, existing.id))
        .returning();

      await tx.insert(conversionReconciliationLogs).values({
        conversionEventId: existing.id,
        advertiserOrgId: params.advertiserOrgId,
        action: "reconciled_capi",
        previousState: {
          verifiedByCapi: existing.verifiedByCapi,
          valueMinor: existing.valueMinor,
          attributionStatus: existing.attributionStatus,
        },
        newState: {
          verifiedByCapi: true,
          valueMinor: updated!.valueMinor,
          attributionStatus: updated!.attributionStatus,
        },
        reasonCode:
          existing.valueMinor !== nextValue
            ? "CAPI_RECONCILED_WITH_VALUE_UPDATE"
            : "CAPI_RECONCILED_EVENT",
        source: "capi",
      });

      return {
        status: "reconciled",
        deduplicated: true,
        conversionId: existing.id,
        attributionStatus: updated!.attributionStatus as "attributed" | "unattributed",
        validationStatus: updated!.validationStatus,
      } satisfies ConversionIngestResult;
    }

    await tx.insert(conversionReconciliationLogs).values({
      conversionEventId: existing.id,
      advertiserOrgId: params.advertiserOrgId,
      action: "duplicate_ignored",
      previousState: { validationStatus: existing.validationStatus },
      newState: { validationStatus: existing.validationStatus },
      reasonCode: "DUPLICATE_EVENT_ID",
      source: params.source,
    });

    return {
      status: "duplicate",
      deduplicated: true,
      conversionId: existing.id,
      attributionStatus: existing.attributionStatus as "attributed" | "unattributed",
      validationStatus: "duplicate",
    } satisfies ConversionIngestResult;
  });

  return outcome;
}

// =============================================================================
// 5. Advertiser & Super Admin Conversion Queries
// =============================================================================

export async function getAdvertiserConversionsSummary(
  db: Database,
  advertiserOrgId: string,
  userId: string,
) {
  await assertAdvertiserOrgPermission(db, advertiserOrgId, userId, PERMISSIONS.ADVERTISER_REPORTS_READ);

  const [pixels, keys, events] = await Promise.all([
    db
      .select()
      .from(conversionPixels)
      .where(eq(conversionPixels.advertiserOrgId, advertiserOrgId))
      .orderBy(desc(conversionPixels.createdAt)),
    db
      .select({
        id: conversionApiKeys.id,
        pixelId: conversionApiKeys.pixelId,
        keyPrefix: conversionApiKeys.keyPrefix,
        status: conversionApiKeys.status,
        createdAt: conversionApiKeys.createdAt,
        expiresAt: conversionApiKeys.expiresAt,
        revokedAt: conversionApiKeys.revokedAt,
        lastUsedAt: conversionApiKeys.lastUsedAt,
      })
      .from(conversionApiKeys)
      .where(eq(conversionApiKeys.advertiserOrgId, advertiserOrgId))
      .orderBy(desc(conversionApiKeys.createdAt)),
    db
      .select({
        id: conversionEvents.id,
        pixelId: conversionEvents.pixelId,
        eventId: conversionEvents.eventId,
        eventName: conversionEvents.eventName,
        initialSource: conversionEvents.initialSource,
        reconciledSources: conversionEvents.reconciledSources,
        verifiedByCapi: conversionEvents.verifiedByCapi,
        valueMinor: conversionEvents.valueMinor,
        currency: conversionEvents.currency,
        campaignId: conversionEvents.campaignId,
        validationStatus: conversionEvents.validationStatus,
        attributionStatus: conversionEvents.attributionStatus,
        rejectionReason: conversionEvents.rejectionReason,
        isTest: conversionEvents.isTest,
        eventTimestamp: conversionEvents.eventTimestamp,
        ingestedAt: conversionEvents.ingestedAt,
      })
      .from(conversionEvents)
      .where(eq(conversionEvents.advertiserOrgId, advertiserOrgId))
      .orderBy(desc(conversionEvents.ingestedAt))
      .limit(100),
  ]);

  const metrics = {
    totalReceived: events.length,
    validated: events.filter((e) => e.validationStatus !== "rejected").length,
    attributed: events.filter((e) => e.attributionStatus === "attributed").length,
    unattributed: events.filter((e) => e.attributionStatus === "unattributed").length,
    capiReconciled: events.filter((e) => e.verifiedByCapi).length,
    rejected: events.filter((e) => e.validationStatus === "rejected").length,
  };

  return { pixels, apiKeys: keys, events, metrics };
}

export async function getAdminConversionsOverview(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);

  const [pixels, keys, events, logs] = await Promise.all([
    db.select().from(conversionPixels).orderBy(desc(conversionPixels.createdAt)),
    db
      .select({
        id: conversionApiKeys.id,
        advertiserOrgId: conversionApiKeys.advertiserOrgId,
        pixelId: conversionApiKeys.pixelId,
        keyPrefix: conversionApiKeys.keyPrefix,
        status: conversionApiKeys.status,
        createdAt: conversionApiKeys.createdAt,
        revokedAt: conversionApiKeys.revokedAt,
        lastUsedAt: conversionApiKeys.lastUsedAt,
      })
      .from(conversionApiKeys)
      .orderBy(desc(conversionApiKeys.createdAt)),
    db.select().from(conversionEvents).orderBy(desc(conversionEvents.ingestedAt)).limit(100),
    db
      .select()
      .from(conversionReconciliationLogs)
      .orderBy(desc(conversionReconciliationLogs.createdAt))
      .limit(100),
  ]);

  return {
    pixels,
    apiKeys: keys,
    events,
    reconciliationLogs: logs,
    summary: {
      totalPixels: pixels.length,
      activeKeys: keys.filter((k) => k.status === "active").length,
      totalEvents: events.length,
      attributedEvents: events.filter((e) => e.attributionStatus === "attributed").length,
      capiReconciledEvents: events.filter((e) => e.verifiedByCapi).length,
      duplicateActions: logs.filter((l) => l.action === "duplicate_ignored").length,
    },
  };
}
