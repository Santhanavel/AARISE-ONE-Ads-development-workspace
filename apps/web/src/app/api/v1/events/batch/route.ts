import { loadConfig } from "@aarise/config";
import { EventBatchRequestSchema } from "@aarise/contracts";
import { isPlatformSwitchHalted } from "@aarise/admin";
import { DeliveryRateLimiter } from "@aarise/delivery";
import { processMeasurementEvent } from "@aarise/finance";
import { AuthError } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess } from "@/lib/server";

const eventLimiter = new DeliveryRateLimiter(300, 60_000);

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const limit = eventLimiter.consume(ctx.ipHash ?? "local");
    if (!limit.allowed) {
      throw new AuthError("RATE_LIMITED", "Event batch rate limit exceeded", 429);
    }

    const body = EventBatchRequestSchema.parse(await req.json());
    const db = await getDb(config);
    if (await isPlatformSwitchHalted(db, "event_ingestion")) {
      throw new AuthError("SERVICE_HALTED", "Event ingestion is temporarily halted by operations", 503);
    }
    const keyRing = {
      activeKeyId: "k1",
      keys: { k1: config.SESSION_SECRET },
    };

    const results = [];
    for (const ev of body.events) {
      results.push(await processMeasurementEvent(db, ev, keyRing));
    }

    return jsonSuccess({ results }, 202, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
