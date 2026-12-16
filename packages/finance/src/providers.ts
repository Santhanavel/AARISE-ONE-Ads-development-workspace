import { and, desc, eq, sql } from "drizzle-orm";
import { PERMISSIONS, type CurrencyCode } from "@aarise/contracts";
import {
  auditLogs,
  payoutRequests,
  publisherEarnings,
  type Database,
} from "@aarise/database";
import {
  AuthError,
  getOrgMembership,
  requireOrgPermission,
  requireStaffPermission,
  type RequestContext,
} from "@aarise/auth";
import { getOrCreateLedgerAccount, postLedgerTransaction } from "./ledger";

export interface PaymentProviderAdapter {
  readonly providerName: string;
  createSandboxOrder(params: {
    organizationId: string;
    amountMinor: number;
    currency: CurrencyCode;
    idempotencyKey: string;
  }): Promise<{ providerRef: string; status: "settled" }>;
}

export interface PayoutProviderAdapter {
  readonly providerName: string;
  executeSandboxPayout(params: {
    payoutRequestId: string;
    publisherOrgId: string;
    amountMinor: number;
    currency: CurrencyCode;
  }): Promise<{ providerRef: string; status: "settled_sandbox" }>;
}

export class SandboxPaymentAdapter implements PaymentProviderAdapter {
  readonly providerName = "sandbox_razorpay";

  constructor(private readonly livePaymentsEnabled: boolean) {}

  async createSandboxOrder(params: {
    organizationId: string;
    amountMinor: number;
    currency: CurrencyCode;
    idempotencyKey: string;
  }): Promise<{ providerRef: string; status: "settled" }> {
    if (this.livePaymentsEnabled) {
      throw new Error("Live payments are strictly disabled without explicit human approval");
    }
    return {
      providerRef: `sbx_order_${params.idempotencyKey.slice(0, 24)}`,
      status: "settled",
    };
  }
}

export class SandboxPayoutAdapter implements PayoutProviderAdapter {
  readonly providerName = "sandbox_razorpayx";

  constructor(private readonly livePayoutsEnabled: boolean) {}

  async executeSandboxPayout(params: {
    payoutRequestId: string;
    publisherOrgId: string;
    amountMinor: number;
    currency: CurrencyCode;
  }): Promise<{ providerRef: string; status: "settled_sandbox" }> {
    if (this.livePayoutsEnabled) {
      throw new Error("Live payouts are strictly disabled without explicit human approval");
    }
    return {
      providerRef: `sbx_payout_${params.payoutRequestId.slice(0, 18)}`,
      status: "settled_sandbox",
    };
  }
}

export async function getPublisherEarningsSummary(
  db: Database,
  publisherOrgId: string,
  userId: string,
) {
  const membership = await getOrgMembership(db, publisherOrgId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_REPORTS_READ);

  const [totals] = await db
    .select({
      pendingMinor: sql<number>`COALESCE(SUM(CASE WHEN ${publisherEarnings.status} = 'pending' THEN ${publisherEarnings.publisherShareMinor} ELSE 0 END), 0)::int`,
      payableMinor: sql<number>`COALESCE(SUM(CASE WHEN ${publisherEarnings.status} IN ('finalized', 'payable') THEN ${publisherEarnings.publisherShareMinor} ELSE 0 END), 0)::int`,
      totalMinor: sql<number>`COALESCE(SUM(${publisherEarnings.publisherShareMinor}), 0)::int`,
    })
    .from(publisherEarnings)
    .where(eq(publisherEarnings.publisherOrgId, publisherOrgId));

  const recent = await db
    .select()
    .from(publisherEarnings)
    .where(eq(publisherEarnings.publisherOrgId, publisherOrgId))
    .orderBy(desc(publisherEarnings.createdAt))
    .limit(50);

  return {
    pendingMinor: Number(totals?.pendingMinor ?? 0),
    payableMinor: Number(totals?.payableMinor ?? 0),
    totalMinor: Number(totals?.totalMinor ?? 0),
    recent,
  };
}

export async function requestPublisherPayout(
  db: Database,
  publisherOrgId: string,
  userId: string,
  amountMinor: number,
  currency: CurrencyCode,
  idempotencyKey: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, publisherOrgId, userId);
  requireOrgPermission(membership, PERMISSIONS.PUBLISHER_PAYOUT_MANAGE);

  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new AuthError("INVALID_AMOUNT", "Payout amount must be a positive integer", 400);
  }

  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(payoutRequests)
      .where(eq(payoutRequests.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existing[0]) return { payout: existing[0], deduplicated: true };

    const [earningsRow] = await tx
      .select({
        totalEarned: sql<number>`COALESCE(SUM(${publisherEarnings.publisherShareMinor}), 0)::int`,
      })
      .from(publisherEarnings)
      .where(
        and(
          eq(publisherEarnings.publisherOrgId, publisherOrgId),
          eq(publisherEarnings.currency, currency),
        ),
      );

    const [paidRow] = await tx
      .select({
        totalRequested: sql<number>`COALESCE(SUM(${payoutRequests.amountMinor}), 0)::int`,
      })
      .from(payoutRequests)
      .where(
        and(
          eq(payoutRequests.publisherOrgId, publisherOrgId),
          eq(payoutRequests.currency, currency),
        ),
      );

    const available = Number(earningsRow?.totalEarned ?? 0) - Number(paidRow?.totalRequested ?? 0);
    if (amountMinor > available) {
      throw new AuthError("INSUFFICIENT_EARNINGS", "Requested payout exceeds available earnings", 409);
    }

    const [payout] = await tx
      .insert(payoutRequests)
      .values({
        publisherOrgId,
        amountMinor,
        currency,
        status: "requested",
        idempotencyKey,
        requestedBy: userId,
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId: publisherOrgId,
      action: "finance.payout_requested",
      targetType: "payout_request",
      targetId: payout!.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { amountMinor, currency },
    });

    return { payout: payout!, deduplicated: false };
  });
}

export async function approveSandboxPayout(
  db: Database,
  payoutRequestId: string,
  approverUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  adapter: PayoutProviderAdapter,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_PAYOUT_APPROVE, mfaVerified);

  const [reqRow] = await db
    .select()
    .from(payoutRequests)
    .where(eq(payoutRequests.id, payoutRequestId))
    .limit(1);

  if (!reqRow) throw new AuthError("NOT_FOUND", "Payout request not found", 404);
  if (reqRow.status !== "requested") {
    throw new AuthError("INVALID_STATE", `Payout is already ${reqRow.status}`, 409);
  }

  const providerResult = await adapter.executeSandboxPayout({
    payoutRequestId: reqRow.id,
    publisherOrgId: reqRow.publisherOrgId,
    amountMinor: reqRow.amountMinor,
    currency: reqRow.currency as CurrencyCode,
  });

  return db.transaction(async (tx) => {
    const pubPendingAcct = await getOrCreateLedgerAccount(
      tx,
      reqRow.publisherOrgId,
      "pub_pending",
      reqRow.currency as CurrencyCode,
    );
    const clearingAcct = await getOrCreateLedgerAccount(
      tx,
      null,
      "sandbox_clearing",
      reqRow.currency as CurrencyCode,
    );

    await postLedgerTransaction(tx, {
      transactionType: "payout_settled",
      referenceType: "payout_request",
      referenceId: reqRow.id,
      idempotencyKey: `payout:${reqRow.id}`,
      currency: reqRow.currency as CurrencyCode,
      isSandbox: true,
      actorUserId: approverUserId,
      entries: [
        {
          ledgerAccountId: pubPendingAcct,
          organizationId: reqRow.publisherOrgId,
          direction: "debit",
          amountMinor: reqRow.amountMinor,
        },
        {
          ledgerAccountId: clearingAcct,
          organizationId: null,
          direction: "credit",
          amountMinor: reqRow.amountMinor,
        },
      ],
    });

    const [updated] = await tx
      .update(payoutRequests)
      .set({
        status: providerResult.status,
        providerRef: providerResult.providerRef,
        approvedBy: approverUserId,
        updatedAt: new Date(),
      })
      .where(eq(payoutRequests.id, reqRow.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: approverUserId,
      organizationId: reqRow.publisherOrgId,
      action: "finance.sandbox_payout_approved",
      targetType: "payout_request",
      targetId: reqRow.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { providerRef: providerResult.providerRef, amountMinor: reqRow.amountMinor },
    });

    return updated!;
  });
}
