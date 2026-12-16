import { loadConfig } from "@aarise/config";
import { revokeSession } from "@aarise/auth";
import {
  buildRequestContext,
  clearSessionCookie,
  getDb,
  getOptionalAuth,
  jsonError,
  jsonSuccess,
} from "@/lib/server";

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    const auth = await getOptionalAuth(db);
    if (auth) {
      await revokeSession(db, auth.session.id, auth.user.id, ctx);
    }
    const res = jsonSuccess({ loggedOut: true }, 200, ctx.requestId);
    clearSessionCookie(res, config);
    return res;
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
