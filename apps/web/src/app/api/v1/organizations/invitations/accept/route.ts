import { loadConfig } from "@aarise/config";
import { AcceptInvitationSchema } from "@aarise/contracts";
import { acceptOrganizationInvitation } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const body = AcceptInvitationSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const membership = await acceptOrganizationInvitation(
      db,
      auth.user.id,
      auth.user.email,
      body.token,
      ctx,
    );
    return jsonSuccess({ membership }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
