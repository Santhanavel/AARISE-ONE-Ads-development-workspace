import { z } from "zod";

export const AppEnvSchema = z.enum(["development", "test", "staging", "production"]);
export type AppEnv = z.infer<typeof AppEnvSchema>;

const RawEnvSchema = z.object({
  APP_ENV: AppEnvSchema.default("development"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().optional().default(""),
  SESSION_SECRET: z.string().default("dev-only-insecure-session-secret-change-me-32chars"),
  MFA_ENCRYPTION_KEY: z.string().default("dev-only-insecure-mfa-key-32chars-min"),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  SANDBOX_MODE: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  LIVE_PAYMENTS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  LIVE_PAYOUTS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  DEFAULT_MARKET: z.string().length(2).default("IN"),
  DEFAULT_CURRENCY: z.enum(["INR", "USD"]).default("INR"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
});

export type AppConfig = z.infer<typeof RawEnvSchema>;

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = RawEnvSchema.parse(env);

  if (parsed.APP_ENV === "staging" || parsed.APP_ENV === "production") {
    if (!parsed.DATABASE_URL) {
      throw new Error(`DATABASE_URL is required in ${parsed.APP_ENV} environment`);
    }
    if (
      parsed.SESSION_SECRET.length < 32 ||
      parsed.SESSION_SECRET.startsWith("dev-only-insecure")
    ) {
      throw new Error(`Strong SESSION_SECRET (>= 32 chars) is required in ${parsed.APP_ENV}`);
    }
    if (
      parsed.MFA_ENCRYPTION_KEY.length < 32 ||
      parsed.MFA_ENCRYPTION_KEY.startsWith("dev-only-insecure")
    ) {
      throw new Error(`Strong MFA_ENCRYPTION_KEY (>= 32 chars) is required in ${parsed.APP_ENV}`);
    }
    if (!parsed.COOKIE_SECURE) {
      throw new Error(`COOKIE_SECURE must be true in ${parsed.APP_ENV}`);
    }
  }

  return parsed;
}
