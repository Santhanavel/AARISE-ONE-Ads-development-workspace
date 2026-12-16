import { loadConfig } from "@aarise/config";
import { LoginRequestSchema } from "@aarise/contracts";
import { loginUser } from "@aarise/auth";
import {
  buildRequestContext,
  getDb,
  jsonError,
  jsonSuccess,
  setSessionCookie,
} from "@/lib/server";

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const body = LoginRequestSchema.parse(await req.json());
    const db = await getDb(config);
    const result = await loginUser(db, body, config.MFA_ENCRYPTION_KEY, ctx);
    const res = jsonSuccess({ user: result.user }, 200, ctx.requestId);
    setSessionCookie(res, result.sessionToken, config);
    return res;
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
