import { loadConfig } from "@aarise/config";
import { ModerationDecisionSchema, UuidSchema } from "@aarise/contracts";
import { reviewAdUnit } from "@aarise/publisher";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ adUnitId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { adUnitId } = await context.params;
    UuidSchema.parse(adUnitId);
    const body = ModerationDecisionSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const adUnit = await reviewAdUnit(
      db,
      adUnitId,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      body,
      ctx,
    );
    return jsonSuccess({ adUnit }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
