import fs from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";

function resolveDrizzleDir(): string {
  const candidates = [
    path.resolve(__dirname, "../drizzle"),
    path.resolve(process.cwd(), "packages/database/drizzle"),
    path.resolve(process.cwd(), "../../packages/database/drizzle"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }
  throw new Error(`Could not locate drizzle migrations directory. Checked: ${candidates.join(", ")}`);
}

/**
 * Applies all SQL migrations in `packages/database/drizzle` to a disposable PGlite instance.
 */
export async function applyMigrationsToPglite(client: PGlite): Promise<void> {
  const drizzleDir = resolveDrizzleDir();
  const files = fs
    .readdirSync(drizzleDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const sqlText = fs.readFileSync(path.join(drizzleDir, file), "utf8");
    await client.exec(sqlText);
  }
}
