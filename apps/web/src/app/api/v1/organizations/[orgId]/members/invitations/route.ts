import { loadConfig } from "@aarise/config";
import { InviteMemberSchema, UuidSchema } from "@aarise/contracts";
import { inviteOrganizationMember } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    UuidSchema.parse(orgId);
    const body = InviteMemberSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const result = await inviteOrganizationMember(db, orgId, auth.user.id, body, ctx);
    return jsonSuccess(result, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
