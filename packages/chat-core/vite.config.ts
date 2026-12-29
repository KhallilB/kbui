import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: { entry: { index: "src/index.ts" }, formats: ["es"], fileName: (_, e) => `${e}.js` },
    sourcemap: true,
  },
});
