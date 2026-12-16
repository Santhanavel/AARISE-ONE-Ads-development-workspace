import { loadConfig } from "@aarise/config";
import { CreateCampaignSchema, UuidSchema } from "@aarise/contracts";
import { createCampaign, listCampaigns } from "@aarise/advertiser";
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
    const campaigns = await listCampaigns(db, orgId, auth.user.id);
    return jsonSuccess({ campaigns }, 200, ctx.requestId);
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
    const body = CreateCampaignSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const campaign = await createCampaign(db, orgId, auth.user.id, body, ctx);
    return jsonSuccess({ campaign }, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
