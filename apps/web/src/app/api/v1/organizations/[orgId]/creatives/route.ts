import { loadConfig } from "@aarise/config";
import { CreateCreativeSchema, UuidSchema } from "@aarise/contracts";
import { createCreative, listCreatives } from "@aarise/advertiser";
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
    const items = await listCreatives(db, orgId, auth.user.id);
    return jsonSuccess({ creatives: items }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    UuidSchema.parse(orgId);
    const body = CreateCreativeSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const result = await createCreative(db, orgId, auth.user.id, body, ctx, {
      allowLocalDevDestination: config.APP_ENV === "development" && config.SANDBOX_MODE,
    });
    return jsonSuccess(result, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
