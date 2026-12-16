import { loadConfig } from "@aarise/config";
import { getAdminConversionsOverview } from "@aarise/finance";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

function isMissingMigration0008(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("does not exist") && msg.includes("conversion_");
}

export async function GET(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    const auth = await requireAuth(db);
    try {
      const overview = await getAdminConversionsOverview(
        db,
        auth.staffRoles,
        Boolean(auth.session.mfaVerifiedAt),
      );
      return jsonSuccess({ migrationPending: false, ...overview }, 200, ctx.requestId);
    } catch (err) {
      if (isMissingMigration0008(err)) {
        return jsonSuccess(
          {
            migrationPending: true,
            pixels: [],
            apiKeys: [],
            events: [],
            reconciliationLogs: [],
            summary: {
              totalPixels: 0,
              activeKeys: 0,
              totalEvents: 0,
              attributedEvents: 0,
              capiReconciledEvents: 0,
              duplicateActions: 0,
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
