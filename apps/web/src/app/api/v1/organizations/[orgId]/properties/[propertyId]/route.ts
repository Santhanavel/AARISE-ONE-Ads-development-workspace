import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { getPropertyDetail } from "@aarise/publisher";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string; propertyId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, propertyId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(propertyId);
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const detail = await getPropertyDetail(db, orgId, propertyId, auth.user.id);
    return jsonSuccess(detail, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
