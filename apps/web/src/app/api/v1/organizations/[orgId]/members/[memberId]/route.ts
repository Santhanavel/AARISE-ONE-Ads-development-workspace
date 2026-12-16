import { loadConfig } from "@aarise/config";
import { UpdateMemberSchema, UuidSchema } from "@aarise/contracts";
import { updateOrganizationMember } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ orgId: string; memberId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, memberId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(memberId);
    const body = UpdateMemberSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const member = await updateOrganizationMember(
      db,
      orgId,
      memberId,
      auth.user.id,
      body,
      ctx,
    );
    return jsonSuccess({ member }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
