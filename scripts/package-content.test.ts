import { expect, test } from "bun:test";
import { checkLicense, checkLinks, checkMap, releaseTree } from "./package-content";

test("the archive must include the complete canonical notice", () => {
  const notice = Buffer.from("MIT\n");
  expect(() => checkLicense(undefined, notice)).toThrow("Missing LICENSE");
  expect(() => checkLicense(Buffer.from("MIT"), notice)).toThrow("Altered LICENSE");
  checkLicense(notice, notice);
});

test("links resolve from the shipped page or a verified release tree", () => {
  const entries = new Set(["docs/page.md", "README.md", "docs/missing", "docs/real file.md"]);
  const check = (text: string) =>
    checkLinks(
      "docs/page.md",
      text,
      entries,
      (tag, path) => tag === "v1.2.3" && path === "docs/a.md",
    );
  const repo = "https://github.com/KhallilB/kbui/blob/";
  check(`[home](../README.md#setup) [ref](${repo}v1.2.3/docs/a.md)`);
  check("[ok](<real file.md>)");
  for (const link of [
    "../../README.md",
    "%2e%2e/../README.md",
    "missing.md",
    "<missing file.md>",
    "/README.md",
    `${repo}v1.2.3/docs/no.md`,
  ]) {
    expect(() => check(`[ref](${link})`)).toThrow("Unresolved");
  }
  expect(() => check("[ref]: ../missing.md")).toThrow("Unresolved");
});

test("maps keep public sources and reject local paths, tests, stories and private copy", () => {
  const valid = { sources: ["../src/index.ts"], sourcesContent: ["export {};"] };
  const check = (map: object) =>
    checkMap("dist/index.js.map", JSON.stringify(map), ["private-fixture"]);
  check(valid);
  for (const extra of [
    { sourcesContent: ["import '../.internal/notes'"] },
    { sourcesContent: ["C:\\Users\\sample\\file.ts"] },
    { sources: ["../src/.internal/notes.ts"] },
    { sourcesContent: ['import "./Bar.stories.tsx"'] },
    { sourcesContent: ['import "./Foo.test.ts"'] },
    { sourceRoot: "/private/" },
    { sources: ["../src/App.test.ts"] },
    { sources: ["../src/App.stories.tsx"] },
    { sources: ["../../outside.ts"] },
    { sourcesContent: ["private-fixture"] },
    { sourcesContent: [["", "Users", "sample", "example"].join("/")] },
  ])
    expect(() => check({ ...valid, ...extra })).toThrow("Unsafe map");
});

test("only the pending release uses the candidate when its tag is absent", () => {
  expect(releaseTree("main", "1.2.3", false)).toBe("HEAD");
  expect(releaseTree("v1.2.3", "1.2.3", false)).toBe("HEAD");
  expect(releaseTree("v1.2.3", "1.2.3", true)).toBe("refs/tags/v1.2.3");
  expect(releaseTree("v1.2.2", "1.2.3", false)).toBe("refs/tags/v1.2.2");
});

test.each(["~~~\n[demo](missing.md)\n~~~", "[guide](guide(v2).md)", "`[demo](missing.md)`"])(
  "checks rendered links in %s",
  (text) => {
    checkLinks("README.md", text, new Set(["guide(v2).md"]), () => false);
  },
);
