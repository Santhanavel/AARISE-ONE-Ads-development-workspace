import { loadConfig } from "@aarise/config";
import { UpdateRestrictionsSchema, UuidSchema } from "@aarise/contracts";
import { updatePropertyRestrictions } from "@aarise/publisher";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function PUT(
  req: Request,
  context: { params: Promise<{ orgId: string; propertyId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, propertyId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(propertyId);
    const body = UpdateRestrictionsSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const restrictions = await updatePropertyRestrictions(
      db,
      orgId,
      propertyId,
      auth.user.id,
      body,
      ctx,
    );
    return jsonSuccess({ restrictions }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
