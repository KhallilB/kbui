import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// `--mode snippets` builds the second page; the dev server reaches it at /snippets/.
export default defineConfig(({ mode }) => {
  const snippets = mode === "snippets";
  const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
  return {
    root: here(snippets ? "./experiments/snippets" : "./experiments"),
    base: "./",
    plugins: [react()],
    build: {
      outDir: here(snippets ? "./dist-experiments/snippets" : "./dist-experiments/dist"),
      emptyOutDir: true,
      assetsInlineLimit: 0,
    },
  };
});
