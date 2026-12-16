import { loadConfig } from "@aarise/config";
import { CapiConversionRequestSchema } from "@aarise/contracts";
import { AuthError } from "@aarise/auth";
import { DeliveryRateLimiter } from "@aarise/delivery";
import { ingestCapiConversion } from "@aarise/finance";
import { buildRequestContext, getDb, jsonError, jsonSuccess } from "@/lib/server";

const capiLimiter = new DeliveryRateLimiter(120, 60_000);
const MAX_BODY_BYTES = 64 * 1024;
const MAX_TRANSPORT_SKEW_MS = 5 * 60 * 1000;

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const authHeader = req.headers.get("authorization") ?? "";
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match?.[1]) {
      throw new AuthError("UNAUTHORIZED", "Bearer CAPI credential required", 401);
    }

    const tsHeader = req.headers.get("x-aarise-timestamp");
    if (tsHeader) {
      const tsMs = Date.parse(tsHeader);
      if (Number.isNaN(tsMs) || Math.abs(Date.now() - tsMs) > MAX_TRANSPORT_SKEW_MS) {
        throw new AuthError("REPLAY_REJECTED", "CAPI transport timestamp outside 5-minute window", 400);
      }
    }

    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
      throw new AuthError("PAYLOAD_TOO_LARGE", "CAPI payload exceeds 64 KB limit", 413);
    }

    const body = CapiConversionRequestSchema.parse(JSON.parse(rawText));
    if (!capiLimiter.consume(body.pixelId).allowed) {
      throw new AuthError("RATE_LIMIT_EXCEEDED", "CAPI rate limit exceeded", 429);
    }

    const db = await getDb(config);
    const result = await ingestCapiConversion(
      db,
      match[1].trim(),
      body,
      config.SESSION_SECRET,
    );
    return jsonSuccess(result, 202, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
