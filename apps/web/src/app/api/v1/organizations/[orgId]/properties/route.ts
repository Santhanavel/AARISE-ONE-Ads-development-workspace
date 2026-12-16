import { loadConfig } from "@aarise/config";
import { CreatePropertySchema, UuidSchema } from "@aarise/contracts";
import { createProperty, listProperties } from "@aarise/publisher";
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
    const properties = await listProperties(db, orgId, auth.user.id);
    return jsonSuccess({ properties }, 200, ctx.requestId);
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
    const body = CreatePropertySchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const property = await createProperty(db, orgId, auth.user.id, body, ctx, {
      allowLocalDevDomain: config.APP_ENV === "development" && config.SANDBOX_MODE,
    });
    return jsonSuccess({ property }, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
