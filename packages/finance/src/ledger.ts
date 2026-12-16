import { and, eq, isNull, sql } from "drizzle-orm";
import type { CurrencyCode, LedgerDirection } from "@aarise/contracts";
import {
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  type Database,
} from "@aarise/database";
import { assertBalancedLedgerEntries, createMoney } from "@aarise/domain";

export type LedgerAccountType =
  | "adv_available"
  | "adv_reserved"
  | "adv_expense"
  | "pub_pending"
  | "pub_payable"
  | "platform_revenue"
  | "sandbox_clearing"
  | "refunds_clearing";

export type LedgerTx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function getOrCreateLedgerAccount(
  tx: LedgerTx | Database,
  organizationId: string | null,
  accountType: LedgerAccountType,
  currency: CurrencyCode,
): Promise<string> {
  const existing = await tx
    .select({ id: ledgerAccounts.id })
    .from(ledgerAccounts)
    .where(
      and(
        organizationId
          ? eq(ledgerAccounts.organizationId, organizationId)
          : isNull(ledgerAccounts.organizationId),
        eq(ledgerAccounts.accountType, accountType),
        eq(ledgerAccounts.currency, currency),
      ),
    )
    .limit(1);

  if (existing[0]) return existing[0].id;

  const [created] = await tx
    .insert(ledgerAccounts)
    .values({
      organizationId,
      accountType,
      currency,
    })
    .onConflictDoNothing()
    .returning({ id: ledgerAccounts.id });

  if (created) return created.id;

  // Concurrent insert fallback
  const [retry] = await tx
    .select({ id: ledgerAccounts.id })
    .from(ledgerAccounts)
    .where(
      and(
        organizationId
          ? eq(ledgerAccounts.organizationId, organizationId)
          : isNull(ledgerAccounts.organizationId),
        eq(ledgerAccounts.accountType, accountType),
        eq(ledgerAccounts.currency, currency),
      ),
    )
    .limit(1);

  if (!retry) throw new Error(`Failed to resolve ledger account ${accountType}`);
  return retry.id;
}

export interface PostLedgerInput {
  transactionType: string;
  referenceType: string;
  referenceId: string;
  idempotencyKey: string;
  currency: CurrencyCode;
  isSandbox?: boolean;
  actorUserId?: string | null;
  metadata?: Record<string, unknown>;
  entries: Array<{
    ledgerAccountId: string;
    organizationId: string | null;
    direction: LedgerDirection;
    amountMinor: number;
  }>;
}

export async function postLedgerTransaction(
  tx: LedgerTx,
  input: PostLedgerInput,
): Promise<{ transactionId: string; deduplicated: boolean }> {
  const existing = await tx
    .select({ id: ledgerTransactions.id })
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.idempotencyKey, input.idempotencyKey))
    .limit(1);

  if (existing[0]) {
    return { transactionId: existing[0].id, deduplicated: true };
  }

  assertBalancedLedgerEntries(
    input.entries.map((e) => ({
      accountId: e.ledgerAccountId,
      direction: e.direction,
      money: createMoney(e.amountMinor, input.currency),
    })),
  );

  const [txRow] = await tx
    .insert(ledgerTransactions)
    .values({
      transactionType: input.transactionType,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      idempotencyKey: input.idempotencyKey,
      currency: input.currency,
      isSandbox: input.isSandbox ?? true,
      actorUserId: input.actorUserId ?? null,
      metadata: input.metadata ?? {},
    })
    .returning({ id: ledgerTransactions.id });

  if (!txRow) throw new Error("Failed to insert ledger transaction");

  await tx.insert(ledgerEntries).values(
    input.entries.map((e) => ({
      transactionId: txRow.id,
      ledgerAccountId: e.ledgerAccountId,
      organizationId: e.organizationId,
      direction: e.direction,
      amountMinor: e.amountMinor,
      currency: input.currency,
    })),
  );

  return { transactionId: txRow.id, deduplicated: false };
}

export async function getLedgerAccountNetCredits(
  db: Database | LedgerTx,
  ledgerAccountId: string,
): Promise<{ debits: number; credits: number; netCredits: number }> {
  const [row] = await db
    .select({
      debits: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerEntries.direction} = 'debit' THEN ${ledgerEntries.amountMinor} ELSE 0 END), 0)::int`,
      credits: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerEntries.direction} = 'credit' THEN ${ledgerEntries.amountMinor} ELSE 0 END), 0)::int`,
    })
    .from(ledgerEntries)
    .where(eq(ledgerEntries.ledgerAccountId, ledgerAccountId));

  const debits = Number(row?.debits ?? 0);
  const credits = Number(row?.credits ?? 0);
  return { debits, credits, netCredits: credits - debits };
}
