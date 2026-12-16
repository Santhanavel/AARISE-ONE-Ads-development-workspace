import { loadConfig } from "@aarise/config";
import { UpsertPublisherProfileSchema, UuidSchema } from "@aarise/contracts";
import { getPublisherProfile, upsertPublisherProfile } from "@aarise/publisher";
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
    const profile = await getPublisherProfile(db, orgId, auth.user.id);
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
    const body = UpsertPublisherProfileSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const profile = await upsertPublisherProfile(db, orgId, auth.user.id, body, ctx);
    return jsonSuccess({ profile }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
