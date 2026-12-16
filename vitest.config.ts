import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["packages/**/*.test.ts", "apps/**/*.test.ts"],
    globals: false,
    testTimeout: 15000,
  },
  resolve: {
    alias: {
      "@aarise/admin": path.resolve(__dirname, "packages/admin/src/index.ts"),
      "@aarise/advertiser": path.resolve(__dirname, "packages/advertiser/src/index.ts"),
      "@aarise/contracts": path.resolve(__dirname, "packages/contracts/src/index.ts"),
      "@aarise/config": path.resolve(__dirname, "packages/config/src/index.ts"),
      "@aarise/database": path.resolve(__dirname, "packages/database/src/index.ts"),
      "@aarise/delivery": path.resolve(__dirname, "packages/delivery/src/index.ts"),
      "@aarise/auth": path.resolve(__dirname, "packages/auth/src/index.ts"),
      "@aarise/domain": path.resolve(__dirname, "packages/domain/src/index.ts"),
      "@aarise/finance": path.resolve(__dirname, "packages/finance/src/index.ts"),
      "@aarise/iwin-adapter": path.resolve(__dirname, "packages/iwin-adapter/src/index.ts"),
      "@aarise/publisher": path.resolve(__dirname, "packages/publisher/src/index.ts"),
      "@aarise/sdk-web": path.resolve(__dirname, "packages/sdk-web/src/index.ts"),
      "@aarise/testing": path.resolve(__dirname, "packages/testing/src/index.ts"),
    },
  },
});
