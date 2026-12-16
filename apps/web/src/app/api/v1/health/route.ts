import { sql } from "drizzle-orm";
import { loadConfig } from "@aarise/config";
import { buildRequestContext, getDb, jsonError, jsonSuccess } from "@/lib/server";

export async function GET(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    await db.execute(sql`SELECT 1`);
    return jsonSuccess(
      {
        status: "ok",
        appEnv: config.APP_ENV,
        sandboxMode: config.SANDBOX_MODE,
        livePaymentsEnabled: config.LIVE_PAYMENTS_ENABLED,
        livePayoutsEnabled: config.LIVE_PAYOUTS_ENABLED,
        defaultMarket: config.DEFAULT_MARKET,
        defaultCurrency: config.DEFAULT_CURRENCY,
      },
      200,
      ctx.requestId,
    );
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
