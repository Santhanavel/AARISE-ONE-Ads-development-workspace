import { loadConfig } from "@aarise/config";
import { ModerationDecisionSchema, UuidSchema } from "@aarise/contracts";
import { reviewCampaign } from "@aarise/advertiser";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ campaignId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { campaignId } = await context.params;
    UuidSchema.parse(campaignId);
    const body = ModerationDecisionSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const campaign = await reviewCampaign(
      db,
      campaignId,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      body,
      ctx,
    );
    return jsonSuccess({ campaign }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
