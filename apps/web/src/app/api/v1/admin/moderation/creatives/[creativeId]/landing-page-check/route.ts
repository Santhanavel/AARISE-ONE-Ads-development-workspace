import { loadConfig } from "@aarise/config";
import { AuthError } from "@aarise/auth";
import { runCreativeLandingPageCheck } from "@aarise/advertiser";
import { DeliveryRateLimiter } from "@aarise/delivery";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const landingCheckLimiter = new DeliveryRateLimiter(20, 60_000);

export async function POST(
  req: Request,
  context: { params: Promise<{ creativeId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { creativeId } = await context.params;
    const db = await getDb(config);
    const auth = await requireAuth(db);

    const rate = landingCheckLimiter.consume(`${auth.user.id}:${creativeId}`);
    if (!rate.allowed) {
      throw new AuthError(
        "RATE_LIMIT_EXCEEDED",
        "Too many landing-page verification requests. Please wait before retrying.",
        429,
      );
    }

    const check = await runCreativeLandingPageCheck(
      db,
      creativeId,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      ctx,
    );
    return jsonSuccess(check, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
