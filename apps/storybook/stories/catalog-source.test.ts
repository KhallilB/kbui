import { expect, test } from "bun:test";
import * as publicApi from "@kb.ui/react";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { babelParse, loadCsf } from "storybook/internal/csf-tools";
import { parseApiSection as parseApiSectionFromModule } from "../catalog/api-markdown";
import { catalogPlugin as catalogPluginFromModule } from "../catalog/catalog-plugin";
import { exampleCode } from "../catalog/code";
import {
  componentsRoot,
  loadCatalogSources as loadCatalogSourcesFromModule,
  referenceRoot,
} from "../catalog/component-sources";
import { definitions } from "../catalog/definitions";
import { loadSiteSamples } from "../catalog/site-samples";
import { catalogPlugin, loadCatalogSources, parseApiSection } from "../catalog/source";
import { browsableStories, previewKind } from "../site/catalog-model";
import { compileComponentExample } from "../site/component-code";
import { playgroundKey, sizes, variants } from "../site/playground-model";

// The first catalog load parses every component story before caching it.
test("catalog offers a curated set of useful examples while retaining internal stories", () => {
  expect(loadCatalogSourcesFromModule).toBe(loadCatalogSources);
  const entries = loadCatalogSources();
  for (const entry of entries) {
    const choices = browsableStories(entry);
    expect(choices.length, entry.name).toBeGreaterThan(0);
    expect(choices.length, entry.name).toBeLessThanOrEqual(5);
    expect(
      choices.some((choice) => choice.id === entry.defaultStoryId),
      entry.name,
    ).toBe(true);
    expect(choices.map((choice) => choice.name).join(" "), entry.name).not.toMatch(
      /Token Overrides|Motion Tokens|Evidence|Controlled Refusal|Selected Material|Segmented Updates|Density Motion|Primary Contrast/,
    );
  }
}, 15_000);

test("catalog rejects a missing curated export or an omitted default", () => {
  const radio = definitions.RadioGroup;
  if (!radio) throw new Error("Missing RadioGroup definition");
  const examples = radio.examples;
  try {
    radio.examples = { Default: "Default", MissingExample: "Missing" };
    expect(loadCatalogSources).toThrow("Unknown catalog example: RadioGroup.MissingExample");
    radio.examples = { Segmented: "Segmented" };
    expect(loadCatalogSources).toThrow("Default catalog example missing: RadioGroup");
  } finally {
    radio.examples = examples;
  }
});

// test:themes renders every story in dark; a dark copy only duplicates it.
test("component stories have no dark duplicates", () => {
  const ids = loadCatalogSources().flatMap((entry) => entry.stories.map((story) => story.id));
  expect(ids.filter((id) => /-dark$/.test(id))).toEqual([]);
});

test("catalog covers every public component with canonical API and CSF stories", () => {
  const entries = loadCatalogSources();
  expect(entries.map((entry) => entry.name).sort()).toEqual(
    Object.keys(publicApi)
      .filter((name) => /^[A-Z]/.test(name))
      .sort(),
  );
  for (const entry of entries) {
    expect(entry.api.length, entry.name).toBeGreaterThan(0);
    expect(
      entry.stories.some((story) => story.id === entry.defaultStoryId),
      entry.name,
    ).toBe(true);
    expect(new Set(entry.stories.map((story) => story.id)).size).toBe(entry.stories.length);
  }
});

test("API generation rejects malformed table rows", () => {
  const guide = "## Button\n\n| Prop | Type |\n|---|---|\n| `variant` | `primary` | `ghost` |\n";
  expect(parseApiSectionFromModule).toBe(parseApiSection);
  expect(() => parseApiSectionFromModule(guide, "Button")).toThrow("Malformed API row: Button");
  expect(() =>
    parseApiSectionFromModule("## Button\n\n| Prop | Type |\n|---|bad|\n| `a` | `b` |\n", "Button"),
  ).toThrow("Malformed API table: Button");
  expect(() => parseApiSectionFromModule("## Other\n\nText\n", "Button")).toThrow(
    "Missing canonical API section: Button",
  );
});

test("API generation rejects a missing component row even when notes remain", () => {
  const guide =
    "## Helpers\n\n| Component | Props |\n|---|---|\n| `Stat` | `value` |\n\nSome notes.\n";
  expect(() => parseApiSection(guide, "Helpers", "Badge")).toThrow(
    "Missing canonical API row: Badge",
  );
});

for (const entry of loadCatalogSources()) {
  test(`${entry.name} supplies standalone code for every canonical story`, () => {
    for (const story of entry.stories) {
      const code = "code" in story ? story.code : undefined;
      expect(code, story.id).toBeString();
      if (typeof code !== "string") throw new Error(`Missing code: ${story.id}`);
      expect(code).toContain('import "@kb.ui/react/styles.css"');
      expect(code).not.toContain('import "@kb.ui/css/styles.css"');
      expect(code).toContain('from "@kb.ui/react"');
      expect(code).toContain("export default function Example()");
      expect(code).not.toMatch(/storybook|from ["']\.\.?\//);
      expect(() => babelParse(code), story.id).not.toThrow();
    }
  });
}

test("example code retains inherited props, render helpers and global themes", () => {
  const entries = loadCatalogSources();
  const code = (name: string, id: string) =>
    entries
      .find((entry) => entry.name === name)
      ?.stories.find((story) => story.id.endsWith(`--${id}`))?.code ?? "";
  expect(code("Button", "danger")).toContain('"variant": "danger"');
  expect(code("Button", "secondary")).toContain('"children": "Save changes"');
  function panel(id: string) {
    const Example = compileComponentExample(
      code("Panel", id).replace('import "@kb.ui/react/styles.css";', ""),
      { react: React, "@kb.ui/react": publicApi },
    );
    return renderToStaticMarkup(React.createElement(Example));
  }
  const compact = panel("compact");
  expect(compact).toContain("Compact panel");
  expect(compact).toContain('data-density="compact"');
  expect(panel("token-overrides")).toContain('data-density="standard"');
  expect(code("Panel", "token-overrides")).toContain('root.setAttribute("data-theme", "dark")');
});

test("syntax ranges preserve every example's exact source", () => {
  for (const entry of loadCatalogSources())
    for (const story of entry.stories) {
      const tokens = "tokens" in story ? story.tokens : undefined;
      expect(tokens, story.id).toBeArray();
      if (!Array.isArray(tokens)) throw new Error(`Missing tokens: ${story.id}`);
      let end = 0;
      for (const [start, next, kind] of tokens) {
        expect(start).toBeGreaterThanOrEqual(end);
        expect(next).toBeGreaterThan(start);
        expect(next).toBeLessThanOrEqual(story.code.length);
        expect(kind).toBeString();
        end = next;
      }
      expect(tokens.some((token) => token[2] === "keyword")).toBe(true);
      expect(tokens.some((token) => token[2] === "string")).toBe(true);
    }
});

test("default snippets show selected usage without generated setup", () => {
  const entries = loadCatalogSources();
  for (const entry of entries)
    for (const story of entry.stories) {
      const snippet = "snippet" in story ? story.snippet : undefined;
      expect(snippet, story.id).toBeString();
      if (typeof snippet !== "string") throw new Error("Missing concise example");
      expect(snippet).not.toContain("root.setAttribute");
      expect(snippet).not.toContain("renderExample");
      expect(snippet).not.toContain("ComponentProps");
      expect(snippet.length).toBeLessThan(story.code.length);
      expect(() => babelParse(snippet)).not.toThrow();
    }
});

test("site samples cover every playground state", () => {
  const samples = loadSiteSamples();
  const keys: string[] = [];
  for (const variant of variants)
    for (const size of sizes)
      for (const theme of ["light", "dark"] as const)
        for (const disabled of [true, false])
          for (const reduced of [true, false])
            keys.push(playgroundKey({ variant, size, theme, disabled, reduced }));
  expect(Object.keys(samples.playground).sort()).toEqual(keys.sort());
  const selected =
    samples.playground[
      playgroundKey({ variant: "danger", size: "lg", theme: "dark", disabled: true, reduced: true })
    ];
  expect(selected?.snippet).toContain('variant="danger" size="lg" disabled');
  expect(selected?.snippet).toContain('data-theme="dark"');
  expect(selected?.snippet).toContain('transition: "none"');
  expect(selected?.code).toContain('root.setAttribute("data-theme", "dark")');
  expect(selected?.snippet).toContain('import { Button } from "@kb.ui/react"');
});

test("visible code needs only component imports and usage", () => {
  const samples = loadSiteSamples();
  for (const sample of [
    ...loadCatalogSources().flatMap((entry) => entry.stories),
    ...Object.values(samples.playground),
  ]) {
    expect(sample.snippet).toContain('from "@kb.ui/react"');
    expect(sample.snippet).not.toContain('import "@kb.ui/css/styles.css"');
    expect(sample.snippet).not.toContain("renderExample");
    expect(sample.snippet).not.toContain("document.documentElement");
  }
});

test("dark stateful render declarations stay outside the theme wrapper", () => {
  const csf = loadCsf(
    `import { useState } from "react";
    import { Button } from "./Button";
    export default { title: "Components/Button", component: Button,
      render: function Example() {
        const [count, setCount] = useState(0);
        return <Button onClick={() => setCount(count + 1)}>{count}</Button>;
      } };
    export const Dark = { globals: { theme: "dark" } };`,
    { fileName: "Button.stories.tsx", makeTitle: (title) => title },
  ).parse();
  const sample = exampleCode(csf, "Dark", "Button");
  expect(() => babelParse(sample.snippet)).not.toThrow();
  expect(sample.snippet).toContain('<div data-theme="dark"><Example /></div>');
});

test("API documentation preserves subsection headings", () => {
  const blocks = parseApiSection(
    "## Input\n\nUse a field.\n\n### Search composition\n\nAdd a clear action.\n",
    "Input",
  );
  expect(blocks).toEqual([
    { kind: "paragraph", text: "Use a field." },
    { kind: "heading", level: 3, text: "Search composition" },
    { kind: "paragraph", text: "Add a clear action." },
  ]);
});

test("previewKind classifies layout, surface, and compact catalog previews", () => {
  for (const id of [
    "grid",
    "container",
    "inline",
    "stack",
    "split",
    "separator",
    "panel",
    "scrollarea",
    "stepper",
  ]) {
    expect(previewKind(id), id).toBe("layout");
  }
  for (const id of [
    "popover",
    "input",
    "textarea",
    "fieldset",
    "formactions",
    "errorsummary",
    "select",
    "combobox",
    "multiselect",
    "card",
    "callout",
    "emptystate",
    "skeleton",
    "toast",
    "progress",
  ]) {
    expect(previewKind(id), id).toBe("surface");
  }
  expect(previewKind("spinner")).toBe("compact");
});

test("standalone component pages preserve API tables and nested guidance", () => {
  const page =
    "# Button\n\nUse for actions.\n\n## Usage\n\n```tsx\n<Button>Save</Button>\n```\n\n## Props\n\n| Prop | Type |\n|---|---|\n| `disabled` | `boolean` |\n";
  expect(parseApiSection(page, "Button")).toEqual([
    { kind: "paragraph", text: "Use for actions." },
    { kind: "heading", level: 2, text: "Usage" },
    { kind: "code", text: "<Button>Save</Button>" },
    { kind: "heading", level: 2, text: "Props" },
    { kind: "table", headers: ["Prop", "Type"], rows: [["`disabled`", "`boolean`"]] },
  ]);
});

test("catalogPlugin resolves virtual modules, watches sources, and invalidates on hot updates", () => {
  expect(catalogPluginFromModule).toBe(catalogPlugin);
  const plugin = catalogPlugin();
  const resolveId =
    typeof plugin.resolveId === "function" ? plugin.resolveId : plugin.resolveId?.handler;
  if (!resolveId) throw new Error("Missing resolveId hook");
  expect(resolveId.call({} as never, "virtual:kbui-catalog", undefined, { isEntry: false })).toBe(
    "\0virtual:kbui-catalog",
  );
  expect(resolveId.call({} as never, "virtual:kbui-reference", undefined, { isEntry: false })).toBe(
    "\0virtual:kbui-reference",
  );
  expect(resolveId.call({} as never, "virtual:kbui-system", undefined, { isEntry: false })).toBe(
    "\0virtual:kbui-system",
  );

  const watched: string[] = [];
  const buildStart =
    typeof plugin.buildStart === "function" ? plugin.buildStart : plugin.buildStart?.handler;
  if (!buildStart) throw new Error("Missing buildStart hook");
  buildStart.call(
    {
      addWatchFile(file: string) {
        watched.push(file);
      },
    } as never,
    {} as never,
  );
  expect(watched.some((file) => file.startsWith(referenceRoot))).toBe(true);
  expect(watched.some((file) => file.startsWith(componentsRoot))).toBe(true);

  const invalidated: string[] = [];
  let reloaded = false;
  const handleHotUpdate =
    typeof plugin.handleHotUpdate === "function"
      ? plugin.handleHotUpdate
      : plugin.handleHotUpdate?.handler;
  if (!handleHotUpdate) throw new Error("Missing handleHotUpdate hook");
  const server = {
    moduleGraph: {
      getModuleById(id: string) {
        return { id };
      },
      invalidateModule(mod: { id: string }) {
        invalidated.push(mod.id);
      },
    },
    ws: {
      send(payload: { type: string }) {
        if (payload.type === "full-reload") reloaded = true;
      },
    },
  };
  expect(
    handleHotUpdate.call({} as never, { file: "/unrelated/file.ts", server } as never),
  ).toBeUndefined();
  expect(invalidated).toEqual([]);
  expect(
    handleHotUpdate.call({} as never, { file: `${referenceRoot}/Button.md`, server } as never),
  ).toEqual([]);
  expect(invalidated).toContain("\0virtual:kbui-catalog");
  expect(invalidated).toContain("\0virtual:kbui-reference");
  expect(reloaded).toBe(true);
});

test("only real Markdown headings delimit component sections", () => {
  expect(
    parseApiSection("## Button\n\n~~~txt\n## Literal\n~~~\n\n## Other\n\nIgnore", "Button"),
  ).toEqual([{ kind: "code", text: "## Literal" }]);
});

test("API rows preserve text without outer pipes", () => {
  expect(
    parseApiSection("## Button\n\nProp | Type\n--- | ---\nvariant | string", "Button"),
  ).toEqual([{ kind: "table", headers: ["Prop", "Type"], rows: [["variant", "string"]] }]);
});
