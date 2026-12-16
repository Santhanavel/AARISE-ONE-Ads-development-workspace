import { loadConfig } from "@aarise/config";
import { UpdateAdUnitSchema, UuidSchema } from "@aarise/contracts";
import { updateAdUnit } from "@aarise/publisher";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ orgId: string; adUnitId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, adUnitId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(adUnitId);
    const body = UpdateAdUnitSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const adUnit = await updateAdUnit(db, orgId, adUnitId, auth.user.id, body, ctx);
    return jsonSuccess({ adUnit }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
