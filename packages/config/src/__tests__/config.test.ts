import { describe, expect, it } from "vitest";
import { loadConfig } from "@aarise/config";

describe("Environment Configuration", () => {
  it("loads safe sandbox defaults in development and test", () => {
    const cfg = loadConfig({ APP_ENV: "test", NODE_ENV: "test" });
    expect(cfg.SANDBOX_MODE).toBe(true);
    expect(cfg.LIVE_PAYMENTS_ENABLED).toBe(false);
    expect(cfg.LIVE_PAYOUTS_ENABLED).toBe(false);
    expect(cfg.DEFAULT_MARKET).toBe("IN");
    expect(cfg.DEFAULT_CURRENCY).toBe("INR");
  });

  it("rejects insecure defaults in staging and production", () => {
    expect(() =>
      loadConfig({
        APP_ENV: "production",
        NODE_ENV: "production",
      }),
    ).toThrow(/DATABASE_URL is required/);

    expect(() =>
      loadConfig({
        APP_ENV: "staging",
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://user:pass@host:5432/db",
        SESSION_SECRET: "dev-only-insecure-session-secret-change-me-32chars",
      }),
    ).toThrow(/Strong SESSION_SECRET/);
  });
});
