import { loadConfig } from "@aarise/config";
import { ModerationDecisionSchema, UuidSchema } from "@aarise/contracts";
import { reviewCreative } from "@aarise/advertiser";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ creativeId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { creativeId } = await context.params;
    UuidSchema.parse(creativeId);
    const body = ModerationDecisionSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const creative = await reviewCreative(
      db,
      creativeId,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      body,
      ctx,
    );
    return jsonSuccess({ creative }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
