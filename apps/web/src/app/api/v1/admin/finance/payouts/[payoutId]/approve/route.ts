import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { approveSandboxPayout, SandboxPayoutAdapter } from "@aarise/finance";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ payoutId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { payoutId } = await context.params;
    UuidSchema.parse(payoutId);
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const adapter = new SandboxPayoutAdapter(config.LIVE_PAYOUTS_ENABLED);
    const payout = await approveSandboxPayout(
      db,
      payoutId,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      adapter,
      ctx,
    );
    return jsonSuccess({ payout }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
