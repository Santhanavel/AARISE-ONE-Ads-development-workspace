import { desc, eq } from "drizzle-orm";
import { PERMISSIONS } from "@aarise/contracts";
import {
  auditLogs,
  fraudCaseNotes,
  invalidTrafficCases,
  type Database,
} from "@aarise/database";
import { AuthError, requireStaffPermission, type RequestContext } from "@aarise/auth";

export async function listFraudCases(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_FRAUD_INVESTIGATE, mfaVerified);

  return db
    .select()
    .from(invalidTrafficCases)
    .orderBy(desc(invalidTrafficCases.createdAt))
    .limit(100);
}

export async function investigateFraudCase(
  db: Database,
  caseId: string,
  newReviewStatus: "open" | "upheld" | "dismissed",
  note: string,
  staffUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_FRAUD_INVESTIGATE, mfaVerified);

  const [existing] = await db
    .select()
    .from(invalidTrafficCases)
    .where(eq(invalidTrafficCases.id, caseId))
    .limit(1);

  if (!existing) throw new AuthError("NOT_FOUND", "Fraud case not found", 404);

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(invalidTrafficCases)
      .set({ reviewStatus: newReviewStatus })
      .where(eq(invalidTrafficCases.id, caseId))
      .returning();

    await tx.insert(fraudCaseNotes).values({
      caseId,
      authorUserId: staffUserId,
      note,
      newReviewStatus,
    });

    await tx.insert(auditLogs).values({
      actorUserId: staffUserId,
      organizationId: existing.publisherOrgId,
      action: "admin.fraud_case_updated",
      targetType: "invalid_traffic_case",
      targetId: caseId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        previousStatus: existing.reviewStatus,
        newReviewStatus,
        ruleCode: existing.ruleCode,
      },
    });

    return updated!;
  });
}
