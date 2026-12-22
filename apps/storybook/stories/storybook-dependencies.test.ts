import { expect, test } from "bun:test";
import { resolve } from "node:path";
import config from "../.storybook/main";

// A dependency Vite finds mid-run reloads the page and fails the running stories.
test("every Base UI part a component imports is prepared before stories run", async () => {
  const source = resolve(import.meta.dir, "../../../packages/react/src");
  const used = new Set<string>();
  for (const file of new Bun.Glob("**/*.{ts,tsx}").scanSync(source))
    for (const [, id] of (await Bun.file(resolve(source, file)).text()).matchAll(
      /from "(@base-ui\/react\/[^"]+)"/g,
    ))
      if (id) used.add(id);
  expect(used.size).toBeGreaterThan(0);
  const vite = await config.viteFinal?.({}, {} as never);
  const prepared = vite?.optimizeDeps?.include ?? [];
  expect([...used].filter((id) => !prepared.includes(id))).toEqual([]);
});
