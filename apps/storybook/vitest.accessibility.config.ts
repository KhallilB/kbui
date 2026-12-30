import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
export default defineConfig({
  plugins: [storybookTest({ configDir: ".storybook", tags: { include: ["forced-colors"] } })],
  test: {
    setupFiles: ["./vitest.accessibility.setup.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [
        {
          browser: "chromium",
          name: "chromium-forced-colors",
          provider: playwright({
            contextOptions: { forcedColors: "active", reducedMotion: "reduce" },
          }),
        },
      ],
    },
  },
});
