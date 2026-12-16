import { loadConfig } from "@aarise/config";
import { UuidSchema } from "@aarise/contracts";
import { uploadCreativeAsset } from "@aarise/advertiser";
import { LocalPrivateStorageAdapter, SandboxMalwareScanner } from "@aarise/domain";
import { AuthError } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

const storage = new LocalPrivateStorageAdapter();
const scanner = new SandboxMalwareScanner();

export async function POST(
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

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      throw new AuthError("VALIDATION_ERROR", "Multipart form field 'file' is required", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const asset = await uploadCreativeAsset(
      db,
      orgId,
      auth.user.id,
      { fileName: file.name, mimeType: file.type || undefined, buffer },
      storage,
      scanner,
      ctx,
    );
    return jsonSuccess({ asset }, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
