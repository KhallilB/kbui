import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeExamples } from "../catalog/example-files";
import { releaseProfiles, selectComponents, selectProfiles, selectStories } from "../e2e/profiles";

test("incompatible release browser and viewport cannot silently skip the release suite", () => {
  expect(() => selectProfiles(releaseProfiles, "webkit-mobile", "chromium")).toThrow(
    /webkit-mobile/,
  );
  expect(
    selectProfiles(releaseProfiles, undefined, "webkit").map((profile) => profile.name),
  ).toContain("webkit-mobile");
});

test("misspelled story filters cannot pass on unrelated interactions", () => {
  expect(() => selectStories([{ id: "button" }], "buton")).toThrow(/buton/);
  expect(selectStories([{ id: "button" }, { id: "input" }], "button")).toEqual([{ id: "button" }]);
});

test("a bad component selection cannot skip all documentation checks", () => {
  expect(() => selectComponents([{ name: "Input" }], "Inpt")).toThrow(/Inpt/);
  expect(() => selectComponents([])).toThrow();
});

test("a module cannot overwrite another example's snippet", () => {
  const dir = mkdtempSync(join(tmpdir(), "kbui-examples-"));
  try {
    expect(() =>
      writeExamples(
        dir,
        ["demo", "demo.snippet"].map((id) => ({ id, code: "export {}", snippet: "export {}" })),
      ),
    ).toThrow(/demo.snippet.tsx/);
    expect(readdirSync(dir)).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
