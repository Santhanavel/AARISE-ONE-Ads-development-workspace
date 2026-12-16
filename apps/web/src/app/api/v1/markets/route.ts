import { loadConfig } from "@aarise/config";
import { marketEnablement } from "@aarise/database";
import { buildRequestContext, getDb, jsonError, jsonSuccess } from "@/lib/server";

export async function GET(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    const markets = await db.select().from(marketEnablement);
    return jsonSuccess({ markets }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
