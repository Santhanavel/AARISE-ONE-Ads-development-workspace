import { loadConfig } from "@aarise/config";
import { DeliveryRequestSchema } from "@aarise/contracts";
import { isPlatformSwitchHalted } from "@aarise/admin";
import { decideAd, DeliveryRateLimiter } from "@aarise/delivery";
import { AuthError } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess } from "@/lib/server";

const rateLimiter = new DeliveryRateLimiter(120, 60_000);

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const body = DeliveryRequestSchema.parse(await req.json());
    const rateKey = `${ctx.ipHash ?? "local"}:${body.adUnitId}`;
    const limit = rateLimiter.consume(rateKey);
    if (!limit.allowed) {
      throw new AuthError("RATE_LIMITED", "Delivery rate limit exceeded", 429);
    }

    const db = await getDb(config);
    if (await isPlatformSwitchHalted(db, "delivery_service")) {
      throw new AuthError("SERVICE_HALTED", "Ad delivery is temporarily halted by operations", 503);
    }
    const result = await decideAd(db, body, {
      keyRing: {
        activeKeyId: "k1",
        keys: { k1: config.SESSION_SECRET },
      },
      frequencySalt: config.SESSION_SECRET,
    });

    const res = jsonSuccess(result, 200, ctx.requestId);
    res.headers.set("Cache-Control", result.cacheControl);
    return res;
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
