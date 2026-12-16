import { and, desc, eq, sql } from "drizzle-orm";
import { PERMISSIONS, type CurrencyCode } from "@aarise/contracts";
import {
  advertiserWallets,
  auditLogs,
  campaignBudgetReservations,
  campaigns,
  ledgerTransactions,
  sandboxPaymentIntents,
  type Database,
} from "@aarise/database";
import {
  AuthError,
  getOrgMembership,
  requireOrgPermission,
  type RequestContext,
} from "@aarise/auth";
import { getOrCreateLedgerAccount, postLedgerTransaction } from "./ledger";

export async function getAdvertiserWallet(
  db: Database,
  organizationId: string,
  userId: string,
  currency: CurrencyCode = "INR",
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  const [wallet] = await db
    .select()
    .from(advertiserWallets)
    .where(
      and(
        eq(advertiserWallets.organizationId, organizationId),
        eq(advertiserWallets.currency, currency),
      ),
    )
    .limit(1);

  return (
    wallet ?? {
      organizationId,
      currency,
      availableMinor: 0,
      reservedMinor: 0,
      spentMinor: 0,
      isSandbox: true,
    }
  );
}

export async function listOrganizationTransactions(
  db: Database,
  organizationId: string,
  userId: string,
  limit = 50,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  return db
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.referenceId, organizationId))
    .orderBy(desc(ledgerTransactions.createdAt))
    .limit(Math.min(limit, 100));
}

export async function creditSandboxWallet(
  db: Database,
  organizationId: string,
  userId: string,
  amountMinor: number,
  currency: CurrencyCode,
  idempotencyKey: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_BILLING_MANAGE);

  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new AuthError("INVALID_AMOUNT", "Deposit amount must be a positive integer", 400);
  }
  if (currency !== "INR") {
    throw new AuthError("CURRENCY_DISABLED", "Only INR is enabled in sandbox mode", 403);
  }

  return db.transaction(async (tx) => {
    const existingIntent = await tx
      .select()
      .from(sandboxPaymentIntents)
      .where(eq(sandboxPaymentIntents.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existingIntent[0]) {
      const [wallet] = await tx
        .select()
        .from(advertiserWallets)
        .where(
          and(
            eq(advertiserWallets.organizationId, organizationId),
            eq(advertiserWallets.currency, currency),
          ),
        )
        .limit(1);
      return { wallet: wallet!, deduplicated: true };
    }

    const clearingAcct = await getOrCreateLedgerAccount(tx, null, "sandbox_clearing", currency);
    const availAcct = await getOrCreateLedgerAccount(tx, organizationId, "adv_available", currency);

    const { transactionId } = await postLedgerTransaction(tx, {
      transactionType: "sandbox_deposit",
      referenceType: "organization",
      referenceId: organizationId,
      idempotencyKey: `ledger:${idempotencyKey}`,
      currency,
      isSandbox: true,
      actorUserId: userId,
      metadata: { sandboxDeposit: true },
      entries: [
        {
          ledgerAccountId: clearingAcct,
          organizationId: null,
          direction: "debit",
          amountMinor,
        },
        {
          ledgerAccountId: availAcct,
          organizationId,
          direction: "credit",
          amountMinor,
        },
      ],
    });

    await tx.insert(sandboxPaymentIntents).values({
      organizationId,
      provider: "sandbox_razorpay",
      providerRef: `sbx_pay_${transactionId}`,
      amountMinor,
      currency,
      status: "settled",
      idempotencyKey,
    });

    await tx
      .insert(advertiserWallets)
      .values({
        organizationId,
        currency,
        availableMinor: amountMinor,
        reservedMinor: 0,
        spentMinor: 0,
        isSandbox: true,
      })
      .onConflictDoUpdate({
        target: [advertiserWallets.organizationId, advertiserWallets.currency],
        set: {
          availableMinor: sql`${advertiserWallets.availableMinor} + ${amountMinor}`,
          updatedAt: new Date(),
        },
      });

    const [wallet] = await tx
      .select()
      .from(advertiserWallets)
      .where(
        and(
          eq(advertiserWallets.organizationId, organizationId),
          eq(advertiserWallets.currency, currency),
        ),
      )
      .limit(1);

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "finance.sandbox_wallet_credited",
      targetType: "advertiser_wallet",
      targetId: wallet!.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { amountMinor, currency, transactionId },
    });

    return { wallet: wallet!, deduplicated: false };
  });
}

export async function reserveCampaignBudget(
  db: Database,
  organizationId: string,
  campaignId: string,
  userId: string,
  amountMinor: number,
  idempotencyKey: string,
  ctx: RequestContext,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ADVERTISER_BILLING_MANAGE);

  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new AuthError("INVALID_AMOUNT", "Reservation amount must be a positive integer", 400);
  }

  return db.transaction(async (tx) => {
    const [campaign] = await tx
      .select()
      .from(campaigns)
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)))
      .limit(1);

    if (!campaign) throw new AuthError("NOT_FOUND", "Campaign not found", 404);
    if (amountMinor > campaign.totalBudgetMinor) {
      throw new AuthError(
        "EXCEEDS_CAMPAIGN_BUDGET",
        "Reservation cannot exceed total campaign budget",
        400,
      );
    }

    const currency = campaign.currency as CurrencyCode;
    const availAcct = await getOrCreateLedgerAccount(tx, organizationId, "adv_available", currency);
    const resAcct = await getOrCreateLedgerAccount(tx, organizationId, "adv_reserved", currency);

    const posted = await postLedgerTransaction(tx, {
      transactionType: "budget_reserve",
      referenceType: "campaign",
      referenceId: campaignId,
      idempotencyKey,
      currency,
      isSandbox: true,
      actorUserId: userId,
      entries: [
        { ledgerAccountId: availAcct, organizationId, direction: "debit", amountMinor },
        { ledgerAccountId: resAcct, organizationId, direction: "credit", amountMinor },
      ],
    });

    if (posted.deduplicated) {
      const [resRow] = await tx
        .select()
        .from(campaignBudgetReservations)
        .where(eq(campaignBudgetReservations.campaignId, campaignId))
        .limit(1);
      return { reservation: resRow!, deduplicated: true };
    }

    // Atomic conditional wallet debit (prevents negative available_minor under concurrency)
    const updatedWallet = await tx
      .update(advertiserWallets)
      .set({
        availableMinor: sql`${advertiserWallets.availableMinor} - ${amountMinor}`,
        reservedMinor: sql`${advertiserWallets.reservedMinor} + ${amountMinor}`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(advertiserWallets.organizationId, organizationId),
          eq(advertiserWallets.currency, currency),
          sql`${advertiserWallets.availableMinor} >= ${amountMinor}`,
        ),
      )
      .returning();

    if (updatedWallet.length === 0) {
      throw new AuthError("INSUFFICIENT_FUNDS", "Insufficient available wallet balance", 409);
    }

    await tx
      .insert(campaignBudgetReservations)
      .values({
        campaignId,
        organizationId,
        currency,
        reservedMinor: amountMinor,
        consumedMinor: 0,
        releasedMinor: 0,
        state: "active",
      })
      .onConflictDoUpdate({
        target: [campaignBudgetReservations.campaignId],
        set: {
          reservedMinor: sql`${campaignBudgetReservations.reservedMinor} + ${amountMinor}`,
          state: "active",
          updatedAt: new Date(),
        },
      });

    await tx
      .update(campaigns)
      .set({ fundingStatus: "sandbox_funded", activationStatus: "active", updatedAt: new Date() })
      .where(eq(campaigns.id, campaignId));

    const [reservation] = await tx
      .select()
      .from(campaignBudgetReservations)
      .where(eq(campaignBudgetReservations.campaignId, campaignId))
      .limit(1);

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "finance.campaign_budget_reserved",
      targetType: "campaign",
      targetId: campaignId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { amountMinor, currency },
    });

    return { reservation: reservation!, deduplicated: false };
  });
}
