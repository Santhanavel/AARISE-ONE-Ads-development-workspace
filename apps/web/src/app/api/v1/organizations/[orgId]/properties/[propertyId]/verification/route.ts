import { loadConfig } from "@aarise/config";
import {
  CreateVerificationChallengeSchema,
  UuidSchema,
  VerifyPropertyChallengeSchema,
} from "@aarise/contracts";
import { createVerificationChallenge, verifyPropertyOwnership } from "@aarise/publisher";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string; propertyId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, propertyId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(propertyId);
    const body = CreateVerificationChallengeSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const challenge = await createVerificationChallenge(
      db,
      orgId,
      propertyId,
      auth.user.id,
      body,
      ctx,
    );
    return jsonSuccess({ challenge }, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ orgId: string; propertyId: string }> },
) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const { orgId, propertyId } = await context.params;
    UuidSchema.parse(orgId);
    UuidSchema.parse(propertyId);
    const body = VerifyPropertyChallengeSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const result = await verifyPropertyOwnership(
      db,
      orgId,
      propertyId,
      auth.user.id,
      body,
      ctx,
      {
        allowLocalDevDomain: config.APP_ENV === "development" && config.SANDBOX_MODE,
      },
    );
    return jsonSuccess(result, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
