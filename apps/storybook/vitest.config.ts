import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { chromiumOptions } from "./browser-environment";

export default defineConfig({
  plugins: [storybookTest({ configDir: ".storybook" })],
  optimizeDeps: {
    include: [
      "markdown-to-jsx/react",
      "@babel/standalone",
      "prettier/standalone",
      "prettier/plugins/babel",
      "prettier/plugins/estree",
      "prettier/plugins/postcss",
    ],
  },
  test: {
    name: "storybook",
    // Concurrent browser pages starve transition and focus events.
    maxWorkers: 1,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(chromiumOptions),
      // Same stories twice: default, then with the reduced-motion preference on.
      instances: [
        { browser: "chromium", name: "chromium" },
        {
          browser: "chromium",
          name: "chromium-reduced-motion",
          provider: playwright({ ...chromiumOptions, contextOptions: { reducedMotion: "reduce" } }),
        },
      ],
    },
  },
});
