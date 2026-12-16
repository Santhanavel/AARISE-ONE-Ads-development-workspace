import { loadConfig } from "@aarise/config";
import { RegisterRequestSchema } from "@aarise/contracts";
import { registerUser } from "@aarise/auth";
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
    const body = RegisterRequestSchema.parse(await req.json());
    const db = await getDb(config);
    const result = await registerUser(db, body, ctx);
    const res = jsonSuccess({ user: result.user }, 201, ctx.requestId);
    setSessionCookie(res, result.sessionToken, config);
    return res;
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
