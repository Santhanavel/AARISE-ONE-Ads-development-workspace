import { loadConfig } from "@aarise/config";
import { PixelConversionRequestSchema } from "@aarise/contracts";
import { AuthError } from "@aarise/auth";
import { DeliveryRateLimiter } from "@aarise/delivery";
import { ingestPixelConversion } from "@aarise/finance";
import { buildRequestContext, getDb, jsonError, jsonSuccess } from "@/lib/server";

const pixelLimiter = new DeliveryRateLimiter(60, 60_000);
const MAX_BODY_BYTES = 64 * 1024;

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
      throw new AuthError("PAYLOAD_TOO_LARGE", "Pixel payload exceeds 64 KB limit", 413);
    }

    const body = PixelConversionRequestSchema.parse(JSON.parse(rawText));
    const rateKey = `${body.pixelId}:${ctx.ipHash ?? "anon"}`;
    if (!pixelLimiter.consume(rateKey).allowed) {
      throw new AuthError("RATE_LIMIT_EXCEEDED", "Pixel rate limit exceeded", 429);
    }

    const db = await getDb(config);
    const result = await ingestPixelConversion(
      db,
      body,
      config.SESSION_SECRET,
      req.headers.get("origin"),
    );
    return jsonSuccess(result, 202, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
