import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { chromiumOptions } from "./browser-environment";

// Canonical examples prove default design preserves component behavior, including body portals.
export default defineConfig({
  test: {
    maxWorkers: 1,
    projects: ["light", "dark"].map((theme) => ({
      plugins: [
        storybookTest({
          configDir: ".storybook",
          initialGlobals: { previewTheme: theme },
        }),
      ],
      test: {
        name: `default-theme-${theme}`,
        browser: {
          enabled: true,
          headless: true,
          provider: playwright(chromiumOptions),
          instances: [
            { browser: "chromium" },
            {
              browser: "chromium",
              name: `chromium-${theme}-reduced`,
              provider: playwright({
                ...chromiumOptions,
                contextOptions: { reducedMotion: "reduce" },
              }),
            },
          ],
        },
      },
    })),
  },
});
