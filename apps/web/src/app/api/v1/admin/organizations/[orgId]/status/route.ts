import { z } from "zod";
import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { updateOrganizationStatusAdmin } from "@aarise/admin";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const StatusSchema = z.object({
  status: z.enum(["active", "restricted", "suspended"]),
  reason: z.string().trim().min(3).max(500),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    UuidSchema.parse(orgId);
    const body = StatusSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const organization = await updateOrganizationStatusAdmin(
      db,
      orgId,
      body.status,
      body.reason,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      ctx,
    );
    return jsonSuccess({ organization }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
