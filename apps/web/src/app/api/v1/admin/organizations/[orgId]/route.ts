import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { getAdminOrganizationDetail } from "@aarise/admin";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    UuidSchema.parse(orgId);
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const detail = await getAdminOrganizationDetail(
      db,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      orgId,
    );
    return jsonSuccess(detail, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
