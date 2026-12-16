import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { loadConfig, type AppConfig } from "@aarise/config";
import {
  applyMigrationsToPglite,
  createDatabase,
  seedSandboxBaseline,
  type Database,
} from "@aarise/database";
import {
  AuthError,
  validateSession,
  type AuthenticatedContext,
  type RequestContext,
} from "@aarise/auth";

export const SESSION_COOKIE_NAME = "aarise_session";

let initPromise: Promise<Database> | null = null;

export async function getDb(config: AppConfig = loadConfig()): Promise<Database> {
  if (config.DATABASE_URL) {
    return createDatabase(config.DATABASE_URL);
  }
  if (!initPromise) {
    initPromise = (async () => {
      const localDir =
        config.APP_ENV === "development"
          ? path.resolve(process.cwd(), "../../.pglite/aarise_local")
          : undefined;
      if (localDir) {
        fs.mkdirSync(localDir, { recursive: true });
      }
      const db = createDatabase(undefined, localDir);
      // In local PGlite mode, ensure schema & sandbox seed exist
      const client = (db as unknown as { $client?: unknown }).$client;
      if (client && typeof (client as { exec?: unknown }).exec === "function") {
        await applyMigrationsToPglite(
          client as Parameters<typeof applyMigrationsToPglite>[0],
        );
        await seedSandboxBaseline(db);
      }
      return db;
    })();
  }
  return initPromise;
}

export function buildRequestContext(req: Request, config: AppConfig): RequestContext {
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ipHash = forwarded
    ? crypto.createHmac("sha256", config.SESSION_SECRET).update(forwarded).digest("hex")
    : undefined;
  const userAgent = req.headers.get("user-agent") ?? undefined;
  return { requestId, ipHash, userAgent };
}

export async function getOptionalAuth(
  db: Database,
): Promise<AuthenticatedContext | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return validateSession(db, token);
}

export async function requireAuth(
  db: Database,
): Promise<AuthenticatedContext> {
  const auth = await getOptionalAuth(db);
  if (!auth) {
    throw new AuthError("UNAUTHORIZED", "Authentication required", 401);
  }
  return auth;
}

export function setSessionCookie(
  res: NextResponse,
  token: string,
  config: AppConfig,
): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.COOKIE_SECURE,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookie(res: NextResponse, config: AppConfig): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: config.COOKIE_SECURE,
    path: "/",
    maxAge: 0,
  });
}

export function jsonSuccess<T>(data: T, status = 200, requestId?: string): NextResponse {
  return NextResponse.json(
    { data, request_id: requestId ?? crypto.randomUUID() },
    { status },
  );
}

export function jsonError(err: unknown, requestId: string): NextResponse {
  if (err instanceof AuthError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          request_id: requestId,
          details: [],
        },
      },
      { status: err.statusCode },
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          request_id: requestId,
          details: err.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        },
      },
      { status: 400 },
    );
  }

  console.error(`[${requestId}] Unhandled API error:`, err);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred",
        request_id: requestId,
        details: [],
      },
    },
    { status: 500 },
  );
}
