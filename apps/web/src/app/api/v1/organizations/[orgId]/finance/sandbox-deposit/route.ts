import { z } from "zod";
import { loadConfig } from "@aarise/config";
import { CurrencyCodeSchema, UuidSchema } from "@aarise/contracts";
import { creditSandboxWallet } from "@aarise/finance";
import { AuthError } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const DepositSchema = z.object({
  amountMinor: z.number().int().positive().max(100_000_000),
  currency: CurrencyCodeSchema.default("INR"),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    if (!config.SANDBOX_MODE || config.LIVE_PAYMENTS_ENABLED) {
      throw new AuthError("FORBIDDEN", "Sandbox deposit endpoint is only available in sandbox mode", 403);
    }
    const { orgId } = await context.params;
    UuidSchema.parse(orgId);
    const body = DepositSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const result = await creditSandboxWallet(
      db,
      orgId,
      auth.user.id,
      body.amountMinor,
      body.currency,
      body.idempotencyKey,
      ctx,
    );
    return jsonSuccess(result, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
