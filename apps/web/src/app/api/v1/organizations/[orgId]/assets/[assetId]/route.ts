import { NextResponse } from "next/server";
import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { getCreativeAssetForOrg } from "@aarise/advertiser";
import { LocalPrivateStorageAdapter } from "@aarise/domain";
import { buildRequestContext, getDb, jsonError, requireAuth } from "@/lib/server";

const storage = new LocalPrivateStorageAdapter();

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string; assetId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, assetId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(assetId);
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const { asset, data } = await getCreativeAssetForOrg(
      db,
      orgId,
      assetId,
      auth.user.id,
      storage,
    );
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
