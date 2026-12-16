import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { creativeAssets, creatives, creativeVersions } from "@aarise/database";
import { LocalPrivateStorageAdapter } from "@aarise/domain";
import { buildRequestContext, getDb, jsonError } from "@/lib/server";

const storage = new LocalPrivateStorageAdapter();

export async function GET(
  req: Request,
  context: { params: Promise<{ assetId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { assetId } = await context.params;
    UuidSchema.parse(assetId);
    const db = await getDb(config);

    // Only serve assets that belong to at least one approved creative
    const [approvedRef] = await db
      .select({
        storageKey: creativeAssets.storageKey,
        mimeType: creativeAssets.mimeType,
      })
      .from(creativeAssets)
      .innerJoin(creativeVersions, eq(creativeVersions.assetId, creativeAssets.id))
      .innerJoin(creatives, eq(creatives.id, creativeVersions.creativeId))
      .where(
        and(
          eq(creativeAssets.id, assetId),
          eq(creatives.approvalStatus, "approved"),
        ),
      )
      .limit(1);

    if (!approvedRef) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Approved creative asset not found" } },
        { status: 404 },
      );
    }

    const data = await storage.getObject(approvedRef.storageKey);
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": approvedRef.mimeType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
