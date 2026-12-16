import { z } from "zod";
import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { createSupportTicket, listOrganizationTickets } from "@aarise/admin";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const CreateTicketSchema = z.object({
  category: z.enum([
    "billing_dispute",
    "traffic_dispute",
    "moderation_appeal",
    "technical",
    "ad_report",
  ]),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  subject: z.string().trim().min(3).max(180),
  description: z.string().trim().min(5).max(3000),
  ledgerTransactionId: UuidSchema.optional(),
  billingQualificationId: UuidSchema.optional(),
});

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
    const tickets = await listOrganizationTickets(db, orgId, auth.user.id);
    return jsonSuccess({ tickets }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    UuidSchema.parse(orgId);
    const body = CreateTicketSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const ticket = await createSupportTicket(db, auth.user.id, orgId, body, ctx);
    return jsonSuccess({ ticket }, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
