import { z } from "zod";
import { loadConfig } from "@aarise/config";
import { CreativeFormatSchema } from "@aarise/contracts";
import { updateAdminIwinAdUnit } from "@aarise/admin";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const UpdateIwinAdUnitSchema = z.object({
  isActive: z.boolean().optional(),
  testModeEnabled: z.boolean().optional(),
  supportedFormats: z.array(CreativeFormatSchema).min(1).optional(),
  label: z.enum(["Sponsored", "Advertisement"]).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ adUnitId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { adUnitId } = await context.params;
    const body = UpdateIwinAdUnitSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const updated = await updateAdminIwinAdUnit(
      db,
      adUnitId,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      body,
    );
    return jsonSuccess({ adUnit: updated }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
