import { loadConfig } from "@aarise/config";
import { CreateOrganizationSchema } from "@aarise/contracts";
import { createOrganization, getUserOrganizations } from "@aarise/auth";
import { buildRequestContext, getDb, jsonError, jsonSuccess, requireAuth } from "@/lib/server";

export async function GET(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const organizations = await getUserOrganizations(db, auth.user.id);
    return jsonSuccess({ organizations }, 200, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    const body = CreateOrganizationSchema.parse(await req.json());
    const db = await getDb(config);
    const auth = await requireAuth(db);
    const created = await createOrganization(db, auth.user.id, body, ctx);
    return jsonSuccess(created, 201, ctx.requestId);
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
