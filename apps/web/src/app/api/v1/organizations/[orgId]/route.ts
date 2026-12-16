import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { getOrganizationForMember } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    UuidSchema.parse(orgId);
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const data = await getOrganizationForMember(db, orgId, auth.user.id);
    return jsonSuccess(data, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
