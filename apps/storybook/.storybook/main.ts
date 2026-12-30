import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { StorybookConfig } from "@storybook/react-vite";
import { runtimeImports } from "../catalog/runtime-imports.ts";
import { catalogPlugin } from "../catalog/source.ts";

// Read from source: a part missing here makes Vite reload the page mid-test.
function baseUiParts(): string[] {
  const root = join(import.meta.dirname, "../../../packages/react/src");
  const parts = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.(?:test|spec|d)\.tsx?$/.test(file))
    .flatMap((file) => runtimeImports(readFileSync(join(root, file), "utf8")))
    .filter((id) => id.startsWith("@base-ui/react/"));
  return [...new Set(parts)].sort();
}

const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  staticDirs: ["../site/public"],
  features: { sidebarOnboardingChecklist: false, menuOnboardingChecklist: false },
  core: { disableWhatsNewNotifications: true },
  stories: [
    "../docs/**/*.mdx",
    "../recipes/**/*.stories.tsx",
    "../themes/**/*.stories.tsx",
    "../../../packages/react/src/**/*.stories.tsx",
    ...(process.env.KBUI_STORYBOOK_INTERNAL === "1" ? ["../stories/**/*.stories.tsx"] : []),
  ],
  viteFinal: (config) => ({
    ...config,
    plugins: [...(config.plugins ?? []), catalogPlugin()],
    optimizeDeps: {
      ...config.optimizeDeps,
      include: [
        ...(config.optimizeDeps?.include ?? []),
        "storybook/internal/core-events",
        "storybook/theming",
        ...baseUiParts(),
      ],
    },
  }),
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y", "@storybook/addon-vitest"],
};

export default config;
