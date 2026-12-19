import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    lib: { entry: "src/index.ts", formats: ["es"], fileName: "index" },
    sourcemap: true,
  },
  worker: { format: "es" },
});
