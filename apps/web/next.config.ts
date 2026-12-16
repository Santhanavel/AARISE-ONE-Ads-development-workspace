import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
  ],
};

export default nextConfig;
