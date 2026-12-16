import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { setCampaignActivation } from "@aarise/advertiser";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string; campaignId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, campaignId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(campaignId);
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const campaign = await setCampaignActivation(
      db,
      orgId,
      campaignId,
      auth.user.id,
      "archived",
      ctx,
    );
    return jsonSuccess({ campaign }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
