import fs from "node:fs/promises";
import path from "node:path";

export interface ObjectStorageAdapter {
  putObject(key: string, data: Buffer): Promise<void>;
  getObject(key: string): Promise<Buffer>;
}

/**
 * Stores private uploaded assets outside web root (`public/`) with path traversal protection.
 * Replace with S3-compatible ObjectStorageAdapter in staging/production.
 */
export class LocalPrivateStorageAdapter implements ObjectStorageAdapter {
  constructor(
    private readonly baseDir = path.resolve(process.cwd(), ".aarise-private-storage"),
  ) {}

  private resolveSafePath(key: string): string {
    const normalized = path.normalize(key).replace(/^(\.\.[/\\])+/, "");
    const full = path.resolve(this.baseDir, normalized);
    if (!full.startsWith(this.baseDir + path.sep)) {
      throw new Error("Invalid storage key path");
    }
    return full;
  }

  async putObject(key: string, data: Buffer): Promise<void> {
    const full = this.resolveSafePath(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data);
  }

  async getObject(key: string): Promise<Buffer> {
    const full = this.resolveSafePath(key);
    return fs.readFile(full);
  }
}
