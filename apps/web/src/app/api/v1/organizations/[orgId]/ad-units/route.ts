import { loadConfig } from "@aarise/config";
import { CreateAdUnitSchema, UuidSchema } from "@aarise/contracts";
import { createAdUnit, listAdUnits } from "@aarise/publisher";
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
    const adUnits = await listAdUnits(db, orgId, auth.user.id);
    return jsonSuccess({ adUnits }, 200, ctx.requestId);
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
    const body = CreateAdUnitSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const adUnit = await createAdUnit(db, orgId, auth.user.id, body, ctx);
    return jsonSuccess({ adUnit }, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
