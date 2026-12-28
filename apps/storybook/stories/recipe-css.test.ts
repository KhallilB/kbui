import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCss, paletteRefsIn, rawStyleValuesIn } from "../../../packages/css/src/build";

const recipes = new URL("../recipes/", import.meta.url).pathname;
const cssSrc = new URL("../../../packages/css/src/", import.meta.url).pathname;

// readdir order is platform-dependent.
const files = (await readdir(recipes)).filter((f) => f.endsWith(".css")).sort();

let defined: Set<string>;
let dist: string;

beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), "kbui-recipe-css-"));
  await buildCss(cssSrc, dist);
  const bundled = await readFile(join(dist, "styles.css"), "utf8");
  defined = new Set([...bundled.matchAll(/(--kb-[a-z0-9-]+)\s*:/g)].map((m) => m[1] as string));
});

afterAll(async () => {
  await rm(dist, { recursive: true, force: true });
});

test("every recipe stylesheet is guarded", () => {
  expect(files).toEqual(["inbox.css", "list-detail.css", "request-intake.css"]);
});

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

describe.each(files)("%s", (file) => {
  const read = () => readFile(join(recipes, file), "utf8");

  test("recipe css reads restyle values from tokens", async () => {
    expect(rawStyleValuesIn(await read(), file)).toEqual([]);
  });

  test("recipe css uses no palette primitives or raw colours", async () => {
    expect(paletteRefsIn(await read(), file)).toEqual([]);
  });

  test("recipe css references only defined tokens", async () => {
    const refs = [...(await read()).matchAll(/var\(\s*(--kb-[a-z0-9-]+)/g)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) expect(defined.has(ref as string), `${file}: ${ref}`).toBe(true);
  });

  test("recipe css never selects package parts or overrides package tokens", async () => {
    const body = withoutComments(await read());
    const violations = [
      ...[...body.matchAll(/(?:>\s*)?\.kb-[a-z0-9-]+/g)].map((m) => `${file}: ${m[0]}`),
      ...[...body.matchAll(/(--kb-[a-z0-9-]+)\s*:/g)].map((m) => `${file}: ${m[1]}`),
    ];
    expect(violations).toEqual([]);
  });

  test("seeded hex, spacing and package boundary violations fail", async () => {
    const css = `${await read()}\n.x > .kb-panel-header { --kb-textarea-padding-block: var(--kb-space-3); color: #fff; padding: 12px; }\n`;
    const body = withoutComments(css);
    const violations = [
      ...[...body.matchAll(/(?:>\s*)?\.kb-[a-z0-9-]+/g)].map((m) => `${file}: ${m[0]}`),
      ...[...body.matchAll(/(--kb-[a-z0-9-]+)\s*:/g)].map((m) => `${file}: ${m[1]}`),
    ];
    expect(paletteRefsIn(css, file)).toEqual([`${file}: #fff`]);
    expect(rawStyleValuesIn(css, file)).toEqual([`${file}: padding: 12px`]);
    expect(violations).toEqual([
      `${file}: > .kb-panel-header`,
      `${file}: --kb-textarea-padding-block`,
    ]);
  });
});
