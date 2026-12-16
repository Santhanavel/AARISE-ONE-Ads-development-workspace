import { NextResponse } from "next/server";
import { loadConfig } from "@aarise/config";
import { getPlatformAnalytics, rowsToCsv } from "@aarise/admin";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function GET(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const data = await getPlatformAnalytics(
      db,
      auth.staffRoles,
      Boolean(auth.session.mfaVerifiedAt),
    );

    const url = new URL(req.url);
    if (url.searchParams.get("format") === "csv") {
      const csv = rowsToCsv(data.byMarket);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="platform-analytics.csv"',
        },
      });
    }

    return jsonSuccess(data, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
