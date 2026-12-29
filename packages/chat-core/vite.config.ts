import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: { index: "src/index.ts" },
      formats: ["es"],
      fileName: (_, entry) => `${entry}.js`,
    },
    sourcemap: true,
  },
});
