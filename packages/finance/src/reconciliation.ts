import { and, eq, sql } from "drizzle-orm";
import type { CurrencyCode } from "@aarise/contracts";
import {
  advertiserWallets,
  campaignBudgetReservations,
  ledgerEntries,
  ledgerTransactions,
  publisherEarnings,
  type Database,
} from "@aarise/database";
import { getLedgerAccountNetCredits, getOrCreateLedgerAccount } from "./ledger";

export interface ReconciliationFinding {
  category:
    | "UNBALANCED_TRANSACTION"
    | "WALLET_MISMATCH"
    | "REVENUE_SPLIT_MISMATCH"
    | "RESERVATION_OVERCONSUMED";
  referenceId: string;
  details: string;
}

export interface ReconciliationReport {
  reconciled: boolean;
  checkedTransactions: number;
  checkedWallets: number;
  checkedEarnings: number;
  checkedReservations: number;
  findings: ReconciliationFinding[];
  generatedAt: string;
}

/**
 * Auditable financial reconciliation across ledger transactions, wallets,
 * reservations, and publisher earnings. Never silently mutates discrepancies.
 */
export async function runFinancialReconciliation(db: Database): Promise<ReconciliationReport> {
  const findings: ReconciliationFinding[] = [];

  // 1. Verify every ledger transaction balances (sum(debits) === sum(credits))
  const txSums = await db
    .select({
      transactionId: ledgerTransactions.id,
      debits: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerEntries.direction} = 'debit' THEN ${ledgerEntries.amountMinor} ELSE 0 END), 0)::int`,
      credits: sql<number>`COALESCE(SUM(CASE WHEN ${ledgerEntries.direction} = 'credit' THEN ${ledgerEntries.amountMinor} ELSE 0 END), 0)::int`,
    })
    .from(ledgerTransactions)
    .leftJoin(ledgerEntries, eq(ledgerEntries.transactionId, ledgerTransactions.id))
    .groupBy(ledgerTransactions.id);

  for (const row of txSums) {
    if (Number(row.debits) !== Number(row.credits)) {
      findings.push({
        category: "UNBALANCED_TRANSACTION",
        referenceId: row.transactionId,
        details: `Debits (${row.debits}) !== Credits (${row.credits})`,
      });
    }
  }

  // 2. Verify every advertiser wallet matches its ledger accounts
  const wallets = await db.select().from(advertiserWallets);
  for (const w of wallets) {
    const availAcct = await getOrCreateLedgerAccount(
      db,
      w.organizationId,
      "adv_available",
      w.currency as CurrencyCode,
    );
    const resAcct = await getOrCreateLedgerAccount(
      db,
      w.organizationId,
      "adv_reserved",
      w.currency as CurrencyCode,
    );
    const availBal = await getLedgerAccountNetCredits(db, availAcct);
    const resBal = await getLedgerAccountNetCredits(db, resAcct);

    if (availBal.netCredits !== w.availableMinor || resBal.netCredits !== w.reservedMinor) {
      findings.push({
        category: "WALLET_MISMATCH",
        referenceId: w.id,
        details: `Wallet (avail=${w.availableMinor}, res=${w.reservedMinor}) != Ledger (avail=${availBal.netCredits}, res=${resBal.netCredits})`,
      });
    }
  }

  // 3. Verify publisher earnings split invariant (pub + platform === gross)
  const earnings = await db.select().from(publisherEarnings);
  for (const e of earnings) {
    if (e.publisherShareMinor + e.platformShareMinor !== e.grossAmountMinor) {
      findings.push({
        category: "REVENUE_SPLIT_MISMATCH",
        referenceId: e.id,
        details: `${e.publisherShareMinor} + ${e.platformShareMinor} !== ${e.grossAmountMinor}`,
      });
    }
  }

  // 4. Verify reservation bounds
  const reservations = await db.select().from(campaignBudgetReservations);
  for (const r of reservations) {
    if (r.consumedMinor + r.releasedMinor > r.reservedMinor) {
      findings.push({
        category: "RESERVATION_OVERCONSUMED",
        referenceId: r.id,
        details: `consumed(${r.consumedMinor}) + released(${r.releasedMinor}) > reserved(${r.reservedMinor})`,
      });
    }
  }

  return {
    reconciled: findings.length === 0,
    checkedTransactions: txSums.length,
    checkedWallets: wallets.length,
    checkedEarnings: earnings.length,
    checkedReservations: reservations.length,
    findings,
    generatedAt: new Date().toISOString(),
  };
}
