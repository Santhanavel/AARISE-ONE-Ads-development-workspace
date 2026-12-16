import { loadConfig } from "@aarise/config";
import { UpdateCampaignSchema, UuidSchema } from "@aarise/contracts";
import { getCampaignDetail, updateCampaign } from "@aarise/advertiser";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function GET(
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
    const detail = await getCampaignDetail(db, orgId, campaignId, auth.user.id);
    return jsonSuccess(detail, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ orgId: string; campaignId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, campaignId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(campaignId);
    const body = UpdateCampaignSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const campaign = await updateCampaign(db, orgId, campaignId, auth.user.id, body, ctx);
    return jsonSuccess({ campaign }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
