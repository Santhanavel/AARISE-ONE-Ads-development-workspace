import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  transpilePackages: [
    "@aarise/admin",
    "@aarise/advertiser",
    "@aarise/auth",
    "@aarise/publisher",
    "@aarise/config",
    "@aarise/contracts",
    "@aarise/database",
    "@aarise/delivery",
    "@aarise/domain",
    "@aarise/finance",
    "@aarise/iwin-adapter",
    "@aarise/sdk-web",
  ],
};

export default nextConfig;
