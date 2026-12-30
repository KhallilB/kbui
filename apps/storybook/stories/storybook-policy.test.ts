import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadCsf } from "storybook/internal/csf-tools";

test("regression fixtures stay testable without crowding public docs", () => {
  const root = new URL("../../../packages/react/src/components/", import.meta.url);
  const families = [
    "motion-tokens",
    "token-overrides",
    "nested-theme",
    "controlled-refusal",
    "focus-visible",
    "selected-material",
  ];
  const seen = new Set<string>();
  for (const name of readdirSync(root)) {
    const fileName = fileURLToPath(new URL(`${name}/${name}.stories.tsx`, root));
    const csf = loadCsf(readFileSync(fileName, "utf8"), {
      fileName,
      makeTitle: (title) => title,
    }).parse();
    for (const story of csf.stories) {
      const family = story.id.split("--")[1]?.replace(/-light$/, "");
      if (!family || !families.includes(family)) continue;
      seen.add(family);
      expect(story.tags ?? [], story.id).toContain("!dev");
      expect(story.tags ?? [], story.id).toContain("!autodocs");
      expect(story.tags ?? [], story.id).not.toContain("!test");
    }
  }
  expect([...seen].sort()).toEqual(families.sort());
});
