import { eq } from "drizzle-orm";
import { PERMISSIONS } from "@aarise/contracts";
import { auditLogs, platformKillSwitches, type Database } from "@aarise/database";
import { requireStaffPermission, type RequestContext } from "@aarise/auth";

export type PlatformSwitchKey =
  | "delivery_service"
  | "event_ingestion"
  | "payment_adapters"
  | "payout_adapters";

export async function listKillSwitches(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_AUDIT_READ, mfaVerified);
  return db.select().from(platformKillSwitches);
}

export async function setPlatformKillSwitch(
  db: Database,
  switchKey: PlatformSwitchKey,
  isHalted: boolean,
  reason: string,
  staffUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_SYSTEM_MANAGE, mfaVerified);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(platformKillSwitches)
      .values({
        switchKey,
        isHalted,
        reason,
        updatedByUserId: staffUserId,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [platformKillSwitches.switchKey],
        set: {
          isHalted,
          reason,
          updatedByUserId: staffUserId,
          updatedAt: new Date(),
        },
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: staffUserId,
      organizationId: null,
      action: isHalted ? "admin.kill_switch_activated" : "admin.kill_switch_restored",
      targetType: "platform_kill_switch",
      targetId: switchKey,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { switchKey, isHalted, reason },
    });

    return row!;
  });
}

export async function isPlatformSwitchHalted(
  db: Database,
  switchKey: PlatformSwitchKey,
): Promise<boolean> {
  const [row] = await db
    .select({ isHalted: platformKillSwitches.isHalted })
    .from(platformKillSwitches)
    .where(eq(platformKillSwitches.switchKey, switchKey))
    .limit(1);
  return Boolean(row?.isHalted);
}
