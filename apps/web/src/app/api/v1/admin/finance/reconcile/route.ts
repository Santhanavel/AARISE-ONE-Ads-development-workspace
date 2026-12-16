import { loadConfig } from "@aarise/config";
import { PERMISSIONS } from "@aarise/contracts";
import { requireStaffPermission } from "@aarise/auth";
import { runFinancialReconciliation } from "@aarise/finance";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    const auth = await requireAuth(db);
    requireStaffPermission(
      auth.staffRoles,
      PERMISSIONS.ADMIN_FINANCE_OPERATE,
      Boolean(auth.session.mfaVerifiedAt),
    );
    const report = await runFinancialReconciliation(db);
    return jsonSuccess(report, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
