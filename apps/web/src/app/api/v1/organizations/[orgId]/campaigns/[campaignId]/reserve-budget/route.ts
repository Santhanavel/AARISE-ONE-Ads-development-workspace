import { z } from "zod";
import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { reserveCampaignBudget } from "@aarise/finance";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const ReserveSchema = z.object({
  amountMinor: z.number().int().positive(),
  idempotencyKey: z.string().trim().min(8).max(128),
});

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
    const body = ReserveSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const result = await reserveCampaignBudget(
      db,
      orgId,
      campaignId,
      auth.user.id,
      body.amountMinor,
      body.idempotencyKey,
      ctx,
    );
    return jsonSuccess(result, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
