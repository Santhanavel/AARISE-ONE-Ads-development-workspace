import { and, desc, eq, isNull, lte, or, sql } from "drizzle-orm";
import type { CurrencyCode, MeasurementEvent } from "@aarise/contracts";
import {
  adDecisions,
  advertiserWallets,
  auditLogs,
  billingQualificationRecords,
  campaignBudgetReservations,
  campaigns,
  cpmAccumulationBuckets,
  invalidTrafficCases,
  measurementEvents,
  publisherEarnings,
  revenueShareAgreements,
  type Database,
} from "@aarise/database";
import { verifyDeliveryToken, type SigningKeyRing } from "@aarise/delivery";
import { allocateRevenueShare, createMoney } from "@aarise/domain";
import { AuthError, type RequestContext } from "@aarise/auth";
import { evaluateInvalidTraffic } from "./ivt";
import { getOrCreateLedgerAccount, postLedgerTransaction, type LedgerTx } from "./ledger";

export interface EventProcessingOutcome {
  eventId: string;
  accepted: boolean;
  deduplicated: boolean;
  processingState: string;
  ivtStatus: string;
  billable: boolean;
  chargedMinor: number;
  reason?: string;
}

async function resolveEffectiveRevenueShare(
  tx: LedgerTx,
  publisherOrgId: string,
  currency: CurrencyCode,
  atTime: Date,
) {
  const rows = await tx
    .select()
    .from(revenueShareAgreements)
    .where(
      and(
        eq(revenueShareAgreements.currency, currency),
        lte(revenueShareAgreements.effectiveFrom, atTime),
        or(
          isNull(revenueShareAgreements.effectiveTo),
          sql`${revenueShareAgreements.effectiveTo} > ${atTime}`,
        ),
        or(
          and(
            eq(revenueShareAgreements.scopeType, "organization"),
            eq(revenueShareAgreements.scopeId, publisherOrgId),
          ),
          eq(revenueShareAgreements.scopeType, "global"),
        ),
      ),
    )
    .orderBy(desc(revenueShareAgreements.effectiveFrom))
    .limit(5);

  // Prefer org-specific agreement over global if present
  const orgMatch = rows.find((r) => r.scopeType === "organization");
  const agreement = orgMatch ?? rows[0];
  if (!agreement) {
    throw new Error(`No effective revenue share agreement found for currency ${currency}`);
  }
  return agreement;
}

async function settleChargeInLedger(
  tx: LedgerTx,
  params: {
    eventDbId: string | null;
    campaignId: string;
    advertiserOrgId: string;
    publisherOrgId: string;
    pricingModel: string;
    billableQuantity: number;
    chargeMinor: number;
    currency: CurrencyCode;
    idempotencyKey: string;
    txType: "cpc_charge" | "cpm_charge" | "fixed_placement_charge";
    effectiveAt: Date;
  },
): Promise<{ charged: boolean; reason?: string }> {
  // Atomic budget reservation consumption guard
  const updatedRes = await tx
    .update(campaignBudgetReservations)
    .set({
      consumedMinor: sql`${campaignBudgetReservations.consumedMinor} + ${params.chargeMinor}`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(campaignBudgetReservations.campaignId, params.campaignId),
        eq(campaignBudgetReservations.state, "active"),
        sql`${campaignBudgetReservations.consumedMinor} + ${campaignBudgetReservations.releasedMinor} + ${params.chargeMinor} <= ${campaignBudgetReservations.reservedMinor}`,
      ),
    )
    .returning();

  if (updatedRes.length === 0) {
    return { charged: false, reason: "CAMPAIGN_RESERVATION_EXHAUSTED" };
  }

  await tx
    .update(advertiserWallets)
    .set({
      reservedMinor: sql`${advertiserWallets.reservedMinor} - ${params.chargeMinor}`,
      spentMinor: sql`${advertiserWallets.spentMinor} + ${params.chargeMinor}`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(advertiserWallets.organizationId, params.advertiserOrgId),
        eq(advertiserWallets.currency, params.currency),
      ),
    );

  const agreement = await resolveEffectiveRevenueShare(
    tx,
    params.publisherOrgId,
    params.currency,
    params.effectiveAt,
  );

  const split = allocateRevenueShare(
    createMoney(params.chargeMinor, params.currency),
    agreement.publisherShareBps,
    agreement.platformShareBps,
  );

  const [qualRecord] = await tx
    .insert(billingQualificationRecords)
    .values({
      eventId: params.eventDbId,
      campaignId: params.campaignId,
      publisherOrgId: params.publisherOrgId,
      pricingModel: params.pricingModel,
      billableQuantity: params.billableQuantity,
      grossAmountMinor: params.chargeMinor,
      currency: params.currency,
      idempotencyKey: params.idempotencyKey,
      status: "qualified",
    })
    .returning();

  const resAcct = await getOrCreateLedgerAccount(
    tx,
    params.advertiserOrgId,
    "adv_reserved",
    params.currency,
  );
  const pubAcct = await getOrCreateLedgerAccount(
    tx,
    params.publisherOrgId,
    "pub_pending",
    params.currency,
  );
  const platAcct = await getOrCreateLedgerAccount(
    tx,
    null,
    "platform_revenue",
    params.currency,
  );

  const entries: Array<{
    ledgerAccountId: string;
    organizationId: string | null;
    direction: "debit" | "credit";
    amountMinor: number;
  }> = [
    {
      ledgerAccountId: resAcct,
      organizationId: params.advertiserOrgId,
      direction: "debit",
      amountMinor: params.chargeMinor,
    },
  ];
  if (split.publisher.amountMinor > 0) {
    entries.push({
      ledgerAccountId: pubAcct,
      organizationId: params.publisherOrgId,
      direction: "credit",
      amountMinor: split.publisher.amountMinor,
    });
  }
  if (split.platform.amountMinor > 0) {
    entries.push({
      ledgerAccountId: platAcct,
      organizationId: null,
      direction: "credit",
      amountMinor: split.platform.amountMinor,
    });
  }

  await postLedgerTransaction(tx, {
    transactionType: params.txType,
    referenceType: "billing_qualification",
    referenceId: qualRecord!.id,
    idempotencyKey: `ledger:${params.idempotencyKey}`,
    currency: params.currency,
    isSandbox: true,
    metadata: {
      campaignId: params.campaignId,
      publisherOrgId: params.publisherOrgId,
    },
    entries,
  });

  await tx.insert(publisherEarnings).values({
    billingQualificationId: qualRecord!.id,
    publisherOrgId: params.publisherOrgId,
    campaignId: params.campaignId,
    revenueShareAgreementId: agreement.id,
    currency: params.currency,
    grossAmountMinor: params.chargeMinor,
    publisherShareMinor: split.publisher.amountMinor,
    platformShareMinor: split.platform.amountMinor,
    status: "pending",
  });

  return { charged: true };
}

export async function processMeasurementEvent(
  db: Database,
  event: MeasurementEvent,
  keyRing: SigningKeyRing,
): Promise<EventProcessingOutcome> {
  // Stage 1 & 2: Token & Delivery Context Validation
  let tokenValid = false;
  let tokenIsTest = false;
  let tokenCampaignId: string | null = null;
  let tokenCreativeId: string | null = null;

  if (event.deliveryToken) {
    try {
      const claims = verifyDeliveryToken(event.deliveryToken, keyRing, {
        publisherId: event.publisherId,
        propertyId: event.propertyId,
        adUnitId: event.adUnitId,
      });
      if (claims.deliveryId === event.deliveryId) {
        tokenValid = true;
        tokenIsTest = claims.isTest;
        tokenCampaignId = claims.campaignId;
        tokenCreativeId = claims.creativeId;
      }
    } catch {
      tokenValid = false;
    }
  }

  const [decision] = await db
    .select()
    .from(adDecisions)
    .where(eq(adDecisions.deliveryId, event.deliveryId))
    .limit(1);

  // Stage 4: Deduplication check by eventId or (deliveryId + eventType)
  // Invalid-token events use an event-scoped dedupeKey so forged events are audited without poisoning valid deliveryId deduplication.
  const dedupeKey =
    !tokenValid || event.eventType === "sdk_error" || event.eventType === "invalid_token"
      ? `diag:${event.eventId}`
      : `${event.deliveryId}:${event.eventType}`;

  const existing = await db
    .select()
    .from(measurementEvents)
    .where(
      or(
        eq(measurementEvents.eventId, event.eventId),
        eq(measurementEvents.dedupeKey, dedupeKey),
      ),
    )
    .limit(1);

  if (existing[0]) {
    return {
      eventId: event.eventId,
      accepted: true,
      deduplicated: true,
      processingState: existing[0].processingState,
      ivtStatus: existing[0].ivtStatus,
      billable: false,
      chargedMinor: 0,
      reason: "DUPLICATE_EVENT",
    };
  }

  // Stage 5: IVT Evaluation
  const ivt = await evaluateInvalidTraffic(db, event, {
    tokenValid,
    tokenIsTest,
    decisionExists: Boolean(decision),
    decisionCreatedAt: decision?.createdAt,
  });

  const isTest = event.isTest || tokenIsTest || Boolean(decision?.isTest);

  // Stage 3 & 6–9: Persist event + qualify & post billing in transaction
  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(measurementEvents)
      .values({
        eventId: event.eventId,
        eventType: event.eventType,
        deliveryId: event.deliveryId,
        publisherOrgId: event.publisherId,
        propertyId: event.propertyId,
        adUnitId: event.adUnitId,
        campaignId: decision?.campaignId ?? tokenCampaignId,
        creativeId: decision?.creativeId ?? tokenCreativeId,
        schemaVersion: event.schemaVersion,
        sdkVersion: event.sdkVersion,
        eventTime: new Date(event.eventTimestamp),
        isTest,
        dedupeKey,
        processingState: ivt.deterministicReject ? "rejected" : "ivt_checked",
        ivtStatus: ivt.ivtStatus,
        ivtScore: ivt.riskScore,
        ivtReasons: ivt.reasons,
        context: event.context ?? {},
      })
      .onConflictDoNothing()
      .returning();

    if (!inserted) {
      return {
        eventId: event.eventId,
        accepted: true,
        deduplicated: true,
        processingState: "deduplicated",
        ivtStatus: ivt.ivtStatus,
        billable: false,
        chargedMinor: 0,
        reason: "DUPLICATE_EVENT",
      };
    }

    if (ivt.ivtStatus !== "clean") {
      await tx.insert(invalidTrafficCases).values({
        eventId: inserted.id,
        publisherOrgId: event.publisherId,
        propertyId: event.propertyId,
        adUnitId: event.adUnitId,
        campaignId: inserted.campaignId,
        ruleCode: ivt.reasons[0] ?? "IVT_FLAGGED",
        severity: ivt.riskScore >= 80 ? "high" : "medium",
        riskScore: ivt.riskScore,
        evidence: { reasons: ivt.reasons, isTest },
      });
    }

    if (ivt.deterministicReject || !inserted.campaignId || decision?.isHouseAd) {
      return {
        eventId: event.eventId,
        accepted: !ivt.deterministicReject || isTest,
        deduplicated: false,
        processingState: "rejected",
        ivtStatus: ivt.ivtStatus,
        billable: false,
        chargedMinor: 0,
        reason: ivt.reasons[0] ?? "NOT_BILLABLE",
      };
    }

    const [campaign] = await tx
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, inserted.campaignId))
      .limit(1);

    if (!campaign) {
      return {
        eventId: event.eventId,
        accepted: false,
        deduplicated: false,
        processingState: "rejected",
        ivtStatus: ivt.ivtStatus,
        billable: false,
        chargedMinor: 0,
        reason: "CAMPAIGN_NOT_FOUND",
      };
    }

    const currency = campaign.currency as CurrencyCode;
    let chargeMinor = 0;
    let txType: "cpc_charge" | "cpm_charge" = "cpc_charge";

    if (campaign.pricingModel === "cpc" && event.eventType === "click") {
      chargeMinor = campaign.unitPriceMinor;
      txType = "cpc_charge";
    } else if (campaign.pricingModel === "cpm" && event.eventType === "impression") {
      txType = "cpm_charge";
      await tx
        .insert(cpmAccumulationBuckets)
        .values({
          campaignId: campaign.id,
          accumulatedImpressions: 0,
          billedImpressions: 0,
          billedMinorTotal: 0,
        })
        .onConflictDoNothing();

      const [bucket] = await tx
        .update(cpmAccumulationBuckets)
        .set({
          accumulatedImpressions: sql`${cpmAccumulationBuckets.accumulatedImpressions} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(cpmAccumulationBuckets.campaignId, campaign.id))
        .returning();

      const targetMinor = Number(
        (BigInt(bucket!.accumulatedImpressions) * BigInt(campaign.unitPriceMinor)) / 1000n,
      );
      chargeMinor = targetMinor - bucket!.billedMinorTotal;
      if (chargeMinor > 0) {
        await tx
          .update(cpmAccumulationBuckets)
          .set({
            billedImpressions: bucket!.accumulatedImpressions,
            billedMinorTotal: targetMinor,
            updatedAt: new Date(),
          })
          .where(eq(cpmAccumulationBuckets.campaignId, campaign.id));
      }
    }

    if (chargeMinor <= 0) {
      await tx
        .update(measurementEvents)
        .set({ processingState: "qualified" })
        .where(eq(measurementEvents.id, inserted.id));

      return {
        eventId: event.eventId,
        accepted: true,
        deduplicated: false,
        processingState: "qualified",
        ivtStatus: ivt.ivtStatus,
        billable: false,
        chargedMinor: 0,
      };
    }

    const settled = await settleChargeInLedger(tx, {
      eventDbId: inserted.id,
      campaignId: campaign.id,
      advertiserOrgId: campaign.organizationId,
      publisherOrgId: event.publisherId,
      pricingModel: campaign.pricingModel,
      billableQuantity: 1,
      chargeMinor,
      currency,
      idempotencyKey: `bill:${dedupeKey}`,
      txType,
      effectiveAt: inserted.eventTime,
    });

    if (!settled.charged) {
      await tx
        .update(measurementEvents)
        .set({ processingState: "rejected" })
        .where(eq(measurementEvents.id, inserted.id));

      return {
        eventId: event.eventId,
        accepted: false,
        deduplicated: false,
        processingState: "rejected",
        ivtStatus: ivt.ivtStatus,
        billable: false,
        chargedMinor: 0,
        reason: settled.reason,
      };
    }

    await tx
      .update(measurementEvents)
      .set({ processingState: "posted" })
      .where(eq(measurementEvents.id, inserted.id));

    return {
      eventId: event.eventId,
      accepted: true,
      deduplicated: false,
      processingState: "posted",
      ivtStatus: ivt.ivtStatus,
      billable: true,
      chargedMinor: chargeMinor,
    };
  });
}

/**
 * Bills a fixed-placement campaign commitment once per contractual period (not per impression/click).
 */
export async function billFixedPlacementPeriod(
  db: Database,
  campaignId: string,
  publisherOrgId: string,
  periodKey: string,
  actorUserId: string,
  ctx: RequestContext,
) {
  return db.transaction(async (tx) => {
    const [campaign] = await tx
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);

    if (!campaign) throw new AuthError("NOT_FOUND", "Campaign not found", 404);
    if (campaign.pricingModel !== "fixed_placement") {
      throw new AuthError("INVALID_PRICING_MODEL", "Campaign is not fixed_placement", 400);
    }

    const idempotencyKey = `fixed:${campaignId}:${periodKey}`;
    const existing = await tx
      .select()
      .from(billingQualificationRecords)
      .where(eq(billingQualificationRecords.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existing[0]) {
      return { qualification: existing[0], deduplicated: true };
    }

    const settled = await settleChargeInLedger(tx, {
      eventDbId: null,
      campaignId: campaign.id,
      advertiserOrgId: campaign.organizationId,
      publisherOrgId,
      pricingModel: "fixed_placement",
      billableQuantity: 1,
      chargeMinor: campaign.unitPriceMinor,
      currency: campaign.currency as CurrencyCode,
      idempotencyKey,
      txType: "fixed_placement_charge",
      effectiveAt: new Date(),
    });

    if (!settled.charged) {
      throw new AuthError("RESERVATION_EXHAUSTED", settled.reason ?? "Insufficient reservation", 409);
    }

    const [qual] = await tx
      .select()
      .from(billingQualificationRecords)
      .where(eq(billingQualificationRecords.idempotencyKey, idempotencyKey))
      .limit(1);

    await tx.insert(auditLogs).values({
      actorUserId,
      organizationId: campaign.organizationId,
      action: "finance.fixed_placement_billed",
      targetType: "campaign",
      targetId: campaign.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { periodKey, amountMinor: campaign.unitPriceMinor },
    });

    return { qualification: qual!, deduplicated: false };
  });
}
