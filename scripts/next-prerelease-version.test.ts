import { expect, test } from "bun:test";
import { hasPackageChange, nextPrereleaseVersion } from "./next-prerelease-version";

test("starts the next minor even after a stable patch", () => {
  expect(nextPrereleaseVersion("1.9.8", [["1.9.8"], ["1.9.0-next.14"], []])).toBe("1.10.0-next.0");
});

test("after failure following package two every package gets a fresh suffix", () => {
  const history = [["0.16.0-next.9"], ["0.16.0-next.10"], ["0.16.0-next.11"]];
  expect(nextPrereleaseVersion("0.15.0", history)).toBe("0.16.0-next.12");
  for (const versions of history.slice(0, 2)) versions.push("0.16.0-next.12");
  expect(nextPrereleaseVersion("0.15.0", history)).toBe("0.16.0-next.13");
});

test("stale reruns cannot regress a newer line", () => {
  expect(() => nextPrereleaseVersion("0.15.0", [[], [], ["0.17.0-next.1"]])).toThrow();
});

test("incomplete registry or unstable input cannot allocate", () => {
  expect(() => nextPrereleaseVersion("1.0.0", [[], []])).toThrow();
  expect(() => nextPrereleaseVersion("1.0.0-next.1", [[], [], []])).toThrow();
});

test("release-only version bumps do not trigger publication", () => {
  expect(
    hasPackageChange(
      ["packages/react/package.json"],
      () => ({ version: "0.15.1" }),
      () => ({ version: "0.15.0" }),
    ),
  ).toBe(false);
  expect(
    hasPackageChange(
      ["packages/react/package.json"],
      () => ({ files: ["dist"] }),
      () => ({ files: [] }),
    ),
  ).toBe(true);
  expect(
    hasPackageChange(
      ["packages/css/src/build.ts"],
      () => ({}),
      () => ({}),
    ),
  ).toBe(true);
  expect(
    hasPackageChange(
      ["packages/react/docs/components/A.md", "packages/react/src/A.stories.tsx"],
      () => ({}),
      () => ({}),
    ),
  ).toBe(false);
});
