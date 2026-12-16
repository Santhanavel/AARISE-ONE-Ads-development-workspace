import { z } from "zod";
import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { investigateFraudCase } from "@aarise/admin";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const UpdateCaseSchema = z.object({
  reviewStatus: z.enum(["open", "upheld", "dismissed"]),
  note: z.string().trim().min(3).max(1000),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ caseId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { caseId } = await context.params;
    UuidSchema.parse(caseId);
    const body = UpdateCaseSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const updated = await investigateFraudCase(
      db,
      caseId,
      body.reviewStatus,
      body.note,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      ctx,
    );
    return jsonSuccess({ case: updated }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
