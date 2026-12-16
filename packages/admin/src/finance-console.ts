import { desc } from "drizzle-orm";
import { PERMISSIONS } from "@aarise/contracts";
import {
  advertiserWallets,
  campaignBudgetReservations,
  ledgerTransactions,
  payoutRequests,
  publisherEarnings,
  refundRecords,
  revenueShareAgreements,
  sandboxPaymentIntents,
  type Database,
} from "@aarise/database";
import { requireStaffPermission } from "@aarise/auth";
import { runFinancialReconciliation } from "@aarise/finance";

export async function getAdminFinanceOverview(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);

  const [
    wallets,
    reservations,
    transactions,
    earnings,
    payouts,
    refunds,
    paymentIntents,
    agreements,
    reconciliation,
  ] = await Promise.all([
    db.select().from(advertiserWallets).limit(100),
    db.select().from(campaignBudgetReservations).limit(100),
    db.select().from(ledgerTransactions).orderBy(desc(ledgerTransactions.createdAt)).limit(100),
    db.select().from(publisherEarnings).orderBy(desc(publisherEarnings.createdAt)).limit(100),
    db.select().from(payoutRequests).orderBy(desc(payoutRequests.createdAt)).limit(100),
    db.select().from(refundRecords).orderBy(desc(refundRecords.createdAt)).limit(100),
    db.select().from(sandboxPaymentIntents).orderBy(desc(sandboxPaymentIntents.createdAt)).limit(100),
    db.select().from(revenueShareAgreements).orderBy(desc(revenueShareAgreements.effectiveFrom)),
    runFinancialReconciliation(db),
  ]);

  return {
    wallets,
    reservations,
    transactions,
    earnings,
    payouts,
    refunds,
    paymentIntents,
    agreements,
    reconciliation,
  };
}
