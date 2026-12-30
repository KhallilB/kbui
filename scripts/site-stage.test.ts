import { afterEach, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkProduction, stageSite } from "./site-stage";

const temps: string[] = [];
afterEach(() => {
  for (const path of temps.splice(0)) rmSync(path, { recursive: true, force: true });
});
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "kbui-stage-test-"));
  temps.push(root);
  const source = join(root, "dist");
  for (const file of [
    "index.html",
    "setup/index.html",
    "setup/themes/index.html",
    "compare/index.html",
    "components/index.html",
    "components/qa/index.html",
    "examples/index.html",
    "recipes/index.html",
    "changelog/index.html",
    "playground/index.html",
    "storybook/index.html",
    "storybook/iframe.html",
    "storybook/index.json",
    "assets/main-12345678.js",
  ]) {
    mkdirSync(dirname(join(source, file)), { recursive: true });
    writeFileSync(
      join(source, file),
      file === "storybook/index.json"
        ? JSON.stringify({ entries: { sample: { importPath: "./docs/Example.mdx" } } })
        : file,
    );
  }
  return { source, destination: join(root, "public") };
}

test("deploy artifact serves the subdomain root and drops stale assets", () => {
  const { source, destination } = fixture();
  mkdirSync(destination);
  writeFileSync(join(destination, "stale.js"), "old");
  stageSite(source, destination);
  expect(readdirSync(destination)).toContain("index.html");
  expect(existsSync(join(destination, "kbui"))).toBe(false);
  expect(existsSync(join(destination, "stale.js"))).toBe(false);
  expect(readFileSync(join(destination, "assets/main-12345678.js"), "utf8")).toBe(
    "assets/main-12345678.js",
  );
  expect(readFileSync(join(destination, "components/qa/index.html"), "utf8")).toBe(
    "components/qa/index.html",
  );
  expect(readFileSync(join(destination, "setup/themes/index.html"), "utf8")).toBe(
    "setup/themes/index.html",
  );
});
test("incomplete build fails before replacing previous artifact", () => {
  const { source, destination } = fixture();
  mkdirSync(destination);
  writeFileSync(join(destination, "previous"), "keep");
  rmSync(join(source, "storybook/iframe.html"));
  expect(() => stageSite(source, destination)).toThrow("Missing site entry: storybook/iframe.html");
  expect(readFileSync(join(destination, "previous"), "utf8")).toBe("keep");
});
test("staging cannot overwrite its own source", () => {
  const { source } = fixture();
  expect(() => stageSite(source, source)).toThrow("Staging destination overlaps source");
  expect(() => stageSite(source, join(source, "public"))).toThrow(
    "Staging destination overlaps source",
  );
});

test("missing workspace fails before replacing previous artifact", () => {
  const { source, destination } = fixture();
  mkdirSync(destination);
  writeFileSync(join(destination, "previous"), "keep");
  rmSync(join(source, "compare/index.html"));
  expect(() => stageSite(source, destination)).toThrow("Missing site entry: compare/index.html");
  expect(readFileSync(join(destination, "previous"), "utf8")).toBe("keep");
});

test("missing changelog fails before replacing previous artifact", () => {
  const { source, destination } = fixture();
  mkdirSync(destination);
  writeFileSync(join(destination, "previous"), "keep");
  rmSync(join(source, "changelog/index.html"));
  expect(() => stageSite(source, destination)).toThrow("Missing site entry: changelog/index.html");
  expect(readFileSync(join(destination, "previous"), "utf8")).toBe("keep");
});

test("missing QA entry fails before replacing previous artifact", () => {
  const { source, destination } = fixture();
  mkdirSync(destination);
  writeFileSync(join(destination, "previous"), "keep");
  rmSync(join(source, "components/qa/index.html"));
  expect(() => stageSite(source, destination)).toThrow(
    "Missing site entry: components/qa/index.html",
  );
  expect(readFileSync(join(destination, "previous"), "utf8")).toBe("keep");
});

test("missing recipe route preserves the previous deployment artifact", () => {
  const { source, destination } = fixture();
  mkdirSync(destination);
  writeFileSync(join(destination, "previous"), "keep");
  rmSync(join(source, "recipes/index.html"));
  expect(() => stageSite(source, destination)).toThrow("Missing site entry: recipes/index.html");
  expect(readFileSync(join(destination, "previous"), "utf8")).toBe("keep");
});

test.each([
  ["notes.txt", "private"],
  [
    "storybook/index.json",
    JSON.stringify({
      entries: { sample: { importPath: "./docs/Example.mdx", title: "Validation/Private" } },
    }),
  ],
  ["index.html", String.raw`C:\Users\sample\work.ts`],
  ["index.html", String.raw`..\\.internal\\notes`],
  [
    "storybook/index.json",
    JSON.stringify({ entries: { sample: { importPath: "./docs/Story.stories.tsx" } } }),
  ],
  [
    "storybook/index.json",
    JSON.stringify({
      entries: {
        sample: {
          importPath: "./docs/Example.mdx",
          storiesImports: ["./stories/Internal.stories.tsx"],
        },
      },
    }),
  ],
  ["assets/.hidden-12345678.js", "test"],
  ["storybook/assets/.env", "test"],
  [
    "storybook/index.json",
    JSON.stringify({ entries: { sample: { importPath: "./stories/Internal.stories.tsx" } } }),
  ],
  ["storybook/assets/tmp.js", "test"],
  ["assets/site-ABCDEFGH.js", ["", "Users", "example", "source"].join("/")],
  ["index.html", "-----BEGIN " + "PRIVATE KEY-----"],
  ["storybook/notes", null],
  ["assets/link-12345678.js", null],
] as const)("rejects %s without replacing a good site", (file, content) => {
  const { source, destination } = fixture();
  mkdirSync(destination);
  writeFileSync(join(destination, "previous"), "good");
  const path = join(source, file);
  mkdirSync(dirname(path), { recursive: true });
  if (content === null) symlinkSync(join(source, "index.html"), path);
  else writeFileSync(path, content);
  expect(() => stageSite(source, destination)).toThrow();
  expect(readFileSync(join(destination, "previous"), "utf8")).toBe("good");
});

test("packaged assets must match the validated site", () => {
  const { source, destination } = fixture();

  const assets = join(destination, "v0/workers/default/assets");
  stageSite(source, assets);
  for (const file of ["v0/config.json", "v0/workers/default/worker.config.json"])
    writeFileSync(join(destination, file), "{}");
  checkProduction(destination, source);
  writeFileSync(join(assets, "index.html"), "changed");
  expect(() => checkProduction(destination, source)).toThrow();
  writeFileSync(join(assets, "index.html"), "index.html");
  writeFileSync(join(destination, ".env"), "test");
  expect(() => checkProduction(destination, source)).toThrow();
});

test("a destination with a dotted name inside the source still overlaps", () => {
  const { source } = fixture();
  expect(() => stageSite(source, join(source, "..output"))).toThrow("overlaps");
});

test("the bundled historical release note does not exempt new product wording", () => {
  const { source, destination } = fixture();
  const file = join(source, "assets/main-12345678.js");
  const phrase = ["control", "room"].join(" ");
  const note = `Add the faceted skin fixture and the ${phrase} showcase`;
  writeFileSync(file, `\`${note}\``);
  stageSite(source, destination);
  writeFileSync(file, `\`${note}\` ${phrase}`);
  expect(() => stageSite(source, destination)).toThrow("Sensitive");
});

test("a destination parent cannot alias the source", () => {
  const { source } = fixture();
  const alias = join(dirname(source), "alias");
  symlinkSync(source, alias);
  expect(() => stageSite(source, join(alias, "setup"))).toThrow("overlaps");
  expect(existsSync(join(source, "setup/index.html"))).toBe(true);
});

test("the setup page carries the revision of the staged build", () => {
  const { source, destination } = fixture();
  const sha = "a".repeat(40);
  writeFileSync(join(source, "setup/index.html"), "<html><head></head></html>");
  stageSite(source, destination, sha);
  expect(readFileSync(join(destination, "setup/index.html"), "utf8")).toContain(
    `<meta name="kbui-revision" content="${sha}">`,
  );
});

test("bad revision evidence preserves the previous site", () => {
  const { source, destination } = fixture();
  mkdirSync(destination);
  writeFileSync(join(destination, "previous"), "keep");
  expect(() => stageSite(source, destination, "")).toThrow("Invalid revision");
  expect(() => stageSite(source, destination, "a".repeat(40))).toThrow("Missing setup page head");
  expect(readFileSync(join(destination, "previous"), "utf8")).toBe("keep");
});
