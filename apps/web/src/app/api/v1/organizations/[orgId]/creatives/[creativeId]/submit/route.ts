import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { submitCreative } from "@aarise/advertiser";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string; creativeId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, creativeId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(creativeId);
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const creative = await submitCreative(db, orgId, creativeId, auth.user.id, ctx);
    return jsonSuccess({ creative }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
