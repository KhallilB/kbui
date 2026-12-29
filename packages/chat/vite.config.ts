import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      entry: { index: "src/index.ts" },
      formats: ["es"],
      fileName: (_, entry) => `${entry}.js`,
    },
    sourcemap: true,
    rollupOptions: {
      external: [
        /^react($|\/)/,
        /^react-dom($|\/)/,
        /^@kb\.ui\/chat-core($|\/)/,
        /^@kb\.ui\/react($|\/)/,
      ],
    },
  },
});
