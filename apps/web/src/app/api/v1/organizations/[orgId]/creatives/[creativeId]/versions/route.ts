import { loadConfig } from "@aarise/config";
import { CreateCreativeVersionSchema, UuidSchema } from "@aarise/contracts";
import { createCreativeVersion } from "@aarise/advertiser";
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
    const body = CreateCreativeVersionSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const result = await createCreativeVersion(db, orgId, creativeId, auth.user.id, body, ctx);
    return jsonSuccess(result, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
