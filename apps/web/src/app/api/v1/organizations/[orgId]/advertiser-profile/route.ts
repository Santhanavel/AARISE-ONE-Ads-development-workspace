import { loadConfig } from "@aarise/config";
import { UpsertAdvertiserProfileSchema, UuidSchema } from "@aarise/contracts";
import { getAdvertiserProfile, upsertAdvertiserProfile } from "@aarise/advertiser";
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
    const profile = await getAdvertiserProfile(db, orgId, auth.user.id);
    return jsonSuccess({ profile }, 200, ctx.requestId);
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
    const body = UpsertAdvertiserProfileSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const profile = await upsertAdvertiserProfile(db, orgId, auth.user.id, body, ctx);
    return jsonSuccess({ profile }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
