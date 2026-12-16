import { loadConfig } from "@aarise/config";
import { getUserOrganizations } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function GET(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const organizations = await getUserOrganizations(db, auth.user.id);
    return jsonSuccess(
      {
        user: auth.user,
        mfaVerified: Boolean(auth.session.mfaVerifiedAt),
        staffRoles: auth.staffRoles,
        organizations,
      },
      200,
      ctx.requestId,
    );
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
