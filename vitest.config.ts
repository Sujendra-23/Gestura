import { defineConfig } from "vitest/config";
import { resolve } from "node:path";
export default defineConfig({
  resolve: {
    alias: {
      "@gestura/sdk": resolve("packages/sdk/src/index.ts"),
      "@gestura/three-adapter": resolve("packages/three-adapter/src/index.ts"),
    },
  },
  test: {
    include: ["packages/**/*.test.ts", "apps/studio/**/*.test.tsx"],
    environment: "node",
  },
});
