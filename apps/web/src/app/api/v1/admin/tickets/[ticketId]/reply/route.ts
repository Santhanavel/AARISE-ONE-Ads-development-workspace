import { z } from "zod";
import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { replySupportTicketAdmin } from "@aarise/admin";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const ReplySchema = z.object({
  body: z.string().trim().min(2).max(2000),
  isInternalNote: z.boolean().optional(),
  newStatus: z.enum(["open", "in_progress", "escalated", "resolved", "closed"]).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { ticketId } = await context.params;
    UuidSchema.parse(ticketId);
    const body = ReplySchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const message = await replySupportTicketAdmin(
      db,
      ticketId,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      body,
      ctx,
    );
    return jsonSuccess({ message }, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
