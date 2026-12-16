import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import * as schema from "./schema";

export type Database = ReturnType<typeof drizzlePg<typeof schema>>;

let cachedPgliteDb: Database | null = null;
let cachedPgPool: Pool | null = null;

/**
 * Creates a Drizzle PostgreSQL database instance.
 * - When `connectionString` is provided, uses standard `node-postgres` (`pg` Pool).
 * - When omitted (local dev/test without Postgres), uses an in-process PGlite PostgreSQL instance.
 */
export function createDatabase(connectionString?: string, localDataDir?: string): Database {
  if (connectionString && connectionString.trim().length > 0) {
    if (!cachedPgPool) {
      cachedPgPool = new Pool({ connectionString });
    }
    return drizzlePg(cachedPgPool, { schema });
  }

  if (!cachedPgliteDb) {
    const client = localDataDir ? new PGlite(localDataDir) : new PGlite();
    // drizzle-orm/pglite shares the exact pg-core query builder & types as node-postgres
    cachedPgliteDb = drizzlePglite(client, { schema }) as unknown as Database;
  }
  return cachedPgliteDb;
}

/**
 * Creates an isolated, disposable in-memory PGlite database for automated tests.
 */
export function createTestPgliteClient(): { client: PGlite; db: Database } {
  const client = new PGlite();
  const db = drizzlePglite(client, { schema }) as unknown as Database;
  return { client, db };
}
