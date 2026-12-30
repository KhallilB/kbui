import { expect, test } from "bun:test";
import {
  checkChatCorePackage,
  checkLicense,
  checkLinks,
  checkMap,
  checkNoChatInReactPackage,
  releaseTree,
} from "./package-content";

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

test("chat-core ships with zero runtime dependencies and zero React or DOM imports", () => {
  const clean = new Map([
    ["dist/index.js", "export function assessEvidence() { return []; }"],
    ["dist/index.d.ts", "export declare function assessEvidence(): unknown[];"],
  ]);
  checkChatCorePackage({}, [], clean);
  for (const manifest of [
    { dependencies: { clsx: "^2.1.1" } },
    { peerDependencies: { react: ">=19" } },
    { optionalDependencies: { react: ">=19" } },
  ])
    expect(() => checkChatCorePackage(manifest, [], clean)).toThrow("runtime");
  for (const spec of ["react", "react-dom", "@kb.ui/react", "jsdom"])
    expect(() => checkChatCorePackage({}, [spec], clean)).toThrow("import");
  for (const [file, content] of [
    ["dist/index.d.ts", 'import type { ReactNode } from "react";'],
    ["dist/index.d.ts", '/// <reference lib="dom" />'],
    ["dist/index.js", "export const el = document.createElement('div');"],
    ["dist/index.js", "export const w = window.innerWidth;"],
    ["dist/index.d.ts", "export declare function mount(el: HTMLElement): void;"],
  ] as const)
    expect(() => checkChatCorePackage({}, [], new Map([[file, content]]))).toThrow("React/DOM");
});

test("react tarball ships with zero chat JS, types, dependencies, or CSS", () => {
  const entries = [
    "package.json",
    "dist/index.js",
    "dist/index.d.ts",
    "dist/motion.js",
    "dist/check-versions.js",
    "dist/styles.css",
  ];
  const files = new Map([
    ["dist/index.js", 'import "react"; export const Button = () => null;'],
    ["dist/index.d.ts", "export declare const Button: () => null;"],
    ["dist/check-versions.js", 'const name = "@kb.ui/chat-core";'],
    ["dist/styles.css", ".kb-button { color: var(--kb-color-text); }"],
  ]);
  const manifest = { dependencies: { clsx: "^2.1.1" }, peerDependencies: { react: ">=19" } };
  checkNoChatInReactPackage(manifest, entries, ["react", "clsx"], files);
  const cases: [
    Parameters<typeof checkNoChatInReactPackage>[0],
    string[],
    string[],
    [string, string][],
  ][] = [
    [{ dependencies: { "@kb.ui/chat-core": "^1.0.0" } }, entries, ["react"], []],
    [manifest, [...entries, "dist/components/Chat.js"], ["react"], []],
    [manifest, entries, ["react", "@kb.ui/chat"], []],
    [manifest, entries, ["react"], [["dist/styles.css", ".kb-chat-thread { display: grid; }"]]],
    [manifest, entries, ["react"], [["dist/styles.css", ":root { --kb-chat-gutter: 1rem; }"]]],
    [manifest, entries, ["react"], [["dist/index.js", 'export const cls = "kb-chat-shell";']]],
  ];
  for (const [m, e, imp, extra] of cases) {
    expect(() => checkNoChatInReactPackage(m, e, imp, new Map([...files, ...extra]))).toThrow(
      "chat",
    );
  }
});
