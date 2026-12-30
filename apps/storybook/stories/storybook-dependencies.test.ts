import { expect, test } from "bun:test";
import { resolve } from "node:path";
import config from "../.storybook/main";
import { runtimeImports } from "../catalog/runtime-imports";

test("runtime dependencies include side effects, reexports and nested dynamic imports", () => {
  expect(
    runtimeImports(`
    // import x from "@base-ui/react/unused"
    import type { Props } from "@base-ui/react/types";
    import { type Other } from "types";
    import { type Foo, Menu } from '@base-ui/react/menu';
    import 'setup';
    export * from 'all';
    export type * from "only-types";
    export { type Foo } from "types";
    export { type Other, Button } from "mixed";
    const load = () => import("lazy");
    function render() { return <Menu />; }
  `),
  ).toEqual(["@base-ui/react/menu", "setup", "all", "mixed", "lazy"]);
});

test("every Base UI part a component imports is prepared before stories run", async () => {
  const source = resolve(import.meta.dir, "../../../packages/react/src");
  const used = new Set<string>();
  for (const file of new Bun.Glob("**/*.{ts,tsx}").scanSync(source)) {
    if (/\.(?:test|spec|d)\.tsx?$/.test(file)) continue;
    for (const id of runtimeImports(await Bun.file(resolve(source, file)).text()))
      if (id.startsWith("@base-ui/react/")) used.add(id);
  }
  expect(used.size).toBeGreaterThan(0);
  const vite = await config.viteFinal?.({}, {} as never);
  const prepared = vite?.optimizeDeps?.include ?? [];
  expect(prepared.filter((id) => id.startsWith("@base-ui/react/")).sort()).toEqual(
    [...used].sort(),
  );
});
