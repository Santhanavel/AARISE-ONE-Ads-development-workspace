import { z } from "zod";
import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { createCapiKey, revokeCapiKey, rotateCapiKey } from "@aarise/finance";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const KeyActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), pixelId: UuidSchema }),
  z.object({ action: z.literal("rotate"), keyId: UuidSchema }),
  z.object({ action: z.literal("revoke"), keyId: UuidSchema }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    const body = KeyActionSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);

    if (body.action === "create") {
      const created = await createCapiKey(db, orgId, body.pixelId, auth.user.id, ctx);
      return jsonSuccess(created, 201, ctx.requestId);
    }
    if (body.action === "rotate") {
      const rotated = await rotateCapiKey(db, orgId, body.keyId, auth.user.id, ctx);
      return jsonSuccess(rotated, 200, ctx.requestId);
    }
    const revoked = await revokeCapiKey(db, orgId, body.keyId, auth.user.id, ctx);
    return jsonSuccess({ revoked }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
