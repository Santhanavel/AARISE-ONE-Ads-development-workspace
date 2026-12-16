import { loadConfig } from "@aarise/config";
import { listModerationQueue } from "@aarise/advertiser";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function GET(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const queue = await listModerationQueue(
      db,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
    );
    return jsonSuccess(queue, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
