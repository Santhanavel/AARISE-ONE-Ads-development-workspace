import { loadConfig } from "@aarise/config";
import { ModerationDecisionSchema, UuidSchema } from "@aarise/contracts";
import { reviewPublisherProperty } from "@aarise/publisher";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ propertyId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { propertyId } = await context.params;
    UuidSchema.parse(propertyId);
    const body = ModerationDecisionSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const property = await reviewPublisherProperty(
      db,
      propertyId,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      body,
      ctx,
    );
    return jsonSuccess({ property }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
