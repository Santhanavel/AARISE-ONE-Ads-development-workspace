import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { duplicateAdUnit } from "@aarise/publisher";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string; adUnitId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, adUnitId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(adUnitId);
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const adUnit = await duplicateAdUnit(db, orgId, adUnitId, auth.user.id, ctx);
    return jsonSuccess({ adUnit }, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
