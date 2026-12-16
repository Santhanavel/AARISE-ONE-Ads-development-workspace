import { z } from "zod";
import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { createRefundReversal } from "@aarise/finance";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const RefundSchema = z.object({
  organizationId: UuidSchema,
  originalTransactionId: UuidSchema,
  amountMinor: z.number().int().positive(),
  reasonCode: z.string().trim().min(2).max(64),
  disputeRef: z.string().trim().max(128).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const body = RefundSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const result = await createRefundReversal(
      db,
      body,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      ctx,
    );
    return jsonSuccess(result, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
