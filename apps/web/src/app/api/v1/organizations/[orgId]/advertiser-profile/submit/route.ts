import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { submitAdvertiserProfile } from "@aarise/advertiser";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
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
    const profile = await submitAdvertiserProfile(db, orgId, auth.user.id, ctx);
    return jsonSuccess({ profile }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
