import { loadConfig } from "@aarise/config";
import { ModerationDecisionSchema, UuidSchema } from "@aarise/contracts";
import { reviewAdvertiserProfile } from "@aarise/advertiser";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ profileId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { profileId } = await context.params;
    UuidSchema.parse(profileId);
    const body = ModerationDecisionSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const profile = await reviewAdvertiserProfile(
      db,
      profileId,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      body,
      ctx,
    );
    return jsonSuccess({ profile }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
