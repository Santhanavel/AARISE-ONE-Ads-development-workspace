import { and, eq, sql } from "drizzle-orm";
import { PERMISSIONS, type CurrencyCode } from "@aarise/contracts";
import {
  advertiserWallets,
  auditLogs,
  ledgerTransactions,
  refundRecords,
  type Database,
} from "@aarise/database";
import { AuthError, requireStaffPermission, type RequestContext } from "@aarise/auth";
import { getOrCreateLedgerAccount, postLedgerTransaction } from "./ledger";

export async function createRefundReversal(
  db: Database,
  params: {
    organizationId: string;
    originalTransactionId: string;
    amountMinor: number;
    reasonCode: string;
    disputeRef?: string;
    idempotencyKey: string;
  },
  staffUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_FINANCE_OPERATE, mfaVerified);

  if (!Number.isSafeInteger(params.amountMinor) || params.amountMinor <= 0) {
    throw new AuthError("INVALID_AMOUNT", "Refund amount must be a positive integer", 400);
  }

  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(refundRecords)
      .where(eq(refundRecords.idempotencyKey, params.idempotencyKey))
      .limit(1);

    if (existing[0]) {
      return { refund: existing[0], deduplicated: true };
    }

    const [origTx] = await tx
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.id, params.originalTransactionId))
      .limit(1);

    if (!origTx) {
      throw new AuthError("NOT_FOUND", "Original ledger transaction not found", 404);
    }

    const currency = origTx.currency as CurrencyCode;
    const refundsClearingAcct = await getOrCreateLedgerAccount(
      tx,
      null,
      "refunds_clearing",
      currency,
    );
    const advAvailAcct = await getOrCreateLedgerAccount(
      tx,
      params.organizationId,
      "adv_available",
      currency,
    );

    // Compensating entry: never edits or deletes original ledger entries
    const { transactionId: reversalTxId } = await postLedgerTransaction(tx, {
      transactionType: "refund_reversal",
      referenceType: "ledger_transaction",
      referenceId: origTx.id,
      idempotencyKey: `refund:${params.idempotencyKey}`,
      currency,
      isSandbox: true,
      actorUserId: staffUserId,
      metadata: {
        reasonCode: params.reasonCode,
        disputeRef: params.disputeRef ?? null,
      },
      entries: [
        {
          ledgerAccountId: refundsClearingAcct,
          organizationId: null,
          direction: "debit",
          amountMinor: params.amountMinor,
        },
        {
          ledgerAccountId: advAvailAcct,
          organizationId: params.organizationId,
          direction: "credit",
          amountMinor: params.amountMinor,
        },
      ],
    });

    await tx
      .update(advertiserWallets)
      .set({
        availableMinor: sql`${advertiserWallets.availableMinor} + ${params.amountMinor}`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(advertiserWallets.organizationId, params.organizationId),
          eq(advertiserWallets.currency, currency),
        ),
      );

    const [refund] = await tx
      .insert(refundRecords)
      .values({
        organizationId: params.organizationId,
        originalTransactionId: origTx.id,
        reversalTransactionId: reversalTxId,
        amountMinor: params.amountMinor,
        currency,
        reasonCode: params.reasonCode,
        disputeRef: params.disputeRef ?? null,
        idempotencyKey: params.idempotencyKey,
        createdBy: staffUserId,
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: staffUserId,
      organizationId: params.organizationId,
      action: "finance.refund_reversal_posted",
      targetType: "refund_record",
      targetId: refund!.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        originalTransactionId: origTx.id,
        reversalTransactionId: reversalTxId,
        amountMinor: params.amountMinor,
      },
    });

    return { refund: refund!, deduplicated: false };
  });
}
