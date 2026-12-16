import { z } from "zod";
import { loadConfig } from "@aarise/config";
import { listKillSwitches, setPlatformKillSwitch } from "@aarise/admin";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const SwitchSchema = z.object({
  switchKey: z.enum([
    "delivery_service",
    "event_ingestion",
    "payment_adapters",
    "payout_adapters",
  ]),
  isHalted: z.boolean(),
  reason: z.string().trim().min(3).max(500),
});

export async function GET(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const switches = await listKillSwitches(
      db,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
    );
    return jsonSuccess({ killSwitches: switches }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const body = SwitchSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const updated = await setPlatformKillSwitch(
      db,
      body.switchKey,
      body.isHalted,
      body.reason,
      auth.user.id,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
      ctx,
    );
    return jsonSuccess({ killSwitch: updated }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
