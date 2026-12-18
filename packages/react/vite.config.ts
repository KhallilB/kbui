import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      entry: { index: "src/index.ts", motion: "src/motion/index.ts" },
      formats: ["es"],
      fileName: (_, entry) => `${entry}.js`,
    },
    sourcemap: true,
    rollupOptions: {
      external: [/^react($|\/)/, /^react-dom($|\/)/, /^@base-ui\/react(\/|$)/, "clsx"],
      output: { chunkFileNames: "chunks/[name]-[hash].js" },
    },
  },
});
