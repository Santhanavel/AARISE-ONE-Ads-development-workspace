import { NextResponse } from "next/server";
import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import {
  getAdvertiserAnalytics,
  getPublisherAnalytics,
  rowsToCsv,
} from "@aarise/admin";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId } = await context.params;
    UuidSchema.parse(orgId);
    const url = new URL(req.url);
    const scope = url.searchParams.get("scope") === "publisher" ? "publisher" : "advertiser";
    const format = url.searchParams.get("format");

    const db = await getDb(config);
    const auth = await requireAuth(db);

    if (scope === "publisher") {
      const data = await getPublisherAnalytics(db, orgId, auth.user.id);
      if (format === "csv") {
        return new NextResponse(rowsToCsv(data.properties), {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="publisher-analytics.csv"',
          },
        });
      }
      return jsonSuccess(data, 200, ctx.requestId);
    }

    const data = await getAdvertiserAnalytics(db, orgId, auth.user.id);
    if (format === "csv") {
      return new NextResponse(rowsToCsv(data.campaigns), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="advertiser-analytics.csv"',
        },
      });
    }
    return jsonSuccess(data, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
