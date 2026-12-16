import { loadConfig } from "@aarise/config";
import { CreateConversionPixelSchema } from "@aarise/contracts";
import { createConversionPixel, getAdvertiserConversionsSummary } from "@aarise/finance";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

function isMissingMigration0008(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("does not exist") && msg.includes("conversion_");
}

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    const db = await getDb(config);
    const auth = await requireAuth(db);
    try {
      const data = await getAdvertiserConversionsSummary(db, orgId, auth.user.id);
      return jsonSuccess({ migrationPending: false, ...data }, 200, ctx.requestId);
    } catch (err) {
      if (isMissingMigration0008(err)) {
        return jsonSuccess(
          {
            migrationPending: true,
            pixels: [],
            apiKeys: [],
            events: [],
            metrics: {
              totalReceived: 0,
              validated: 0,
              attributed: 0,
              unattributed: 0,
              capiReconciled: 0,
              rejected: 0,
            },
          },
          200,
          ctx.requestId,
        );
      }
      throw err;
    }
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    const body = CreateConversionPixelSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const pixel = await createConversionPixel(db, orgId, auth.user.id, body, ctx);
    return jsonSuccess({ pixel }, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
