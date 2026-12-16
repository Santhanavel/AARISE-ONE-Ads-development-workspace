import { loadConfig } from "@aarise/config";
import { setupMfa } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const result = await setupMfa(db, auth.user.id, config.MFA_ENCRYPTION_KEY);
    return jsonSuccess(result, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
