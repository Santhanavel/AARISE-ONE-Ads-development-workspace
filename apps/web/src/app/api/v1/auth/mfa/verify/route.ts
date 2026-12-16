import { loadConfig } from "@aarise/config";
import { VerifyMfaRequestSchema } from "@aarise/contracts";
import { confirmAndEnableMfa } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const body = VerifyMfaRequestSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    await confirmAndEnableMfa(
      db,
      auth.user.id,
      auth.session.id,
      body.totpCode,
      config.MFA_ENCRYPTION_KEY,
      ctx,
    );
    return jsonSuccess({ mfaEnabled: true }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
