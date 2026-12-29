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

test("Storybook inputs cannot invalidate or schedule a package build", () => {
  const paths = [
    "packages/react/src/protocol/placement-story.tsx",
    "packages/react/src/components/Card/Card.placement.ts",
    "packages/react/src/components/Card/Card.card.ts",
  ];
  expect(
    hasPackageChange(
      paths,
      () => ({}),
      () => ({}),
    ),
  ).toBe(false);
});

test("lockfile edits limited to the Storybook workspace or release versions skip publication", () => {
  const lock = (version: string): Partial<Bun.BunLockFile> => ({
    workspaces: {
      "apps/storybook": { dependencies: { axe: version } },
      "packages/css": { version },
    },
  });
  expect(
    hasPackageChange(
      ["bun.lock"],
      () => lock("1"),
      () => lock("2"),
    ),
  ).toBe(false);
  expect(
    hasPackageChange(
      ["bun.lock"],
      () => ({ packages: {} }),
      () => ({ packages: { react: ["react@1", "", {}, "hash"] } }),
    ),
  ).toBe(true);
});

test("Storybook-only resolutions skip publication while shared dependencies still trigger", () => {
  const lock = (docs: boolean, shared = "1"): Partial<Bun.BunLockFile> => ({
    workspaces: {
      "apps/storybook": {
        name: "@kb.ui/storybook",
        devDependencies: docs ? { markdown: "1" } : {},
      },
      "packages/react": { dependencies: { react: "1" } },
    },
    packages: {
      react: ["react@1", "", { dependencies: { shared: "*" } }, "hash"],
      shared: [`shared@${shared}`],
      ...(docs && {
        markdown: ["markdown@1", "", { dependencies: { parser: "2", shared: "1" } }, "hash"],
        "markdown/parser": ["parser@2"],
      }),
    },
  });
  const before = () => lock(false);
  const after = () => lock(true);
  expect(hasPackageChange(["bun.lock"], before, after)).toBe(false);
  expect(hasPackageChange(["bun.lock"], after, before)).toBe(false);
  expect(hasPackageChange(["bun.lock"], after, () => lock(true, "2"))).toBe(true);
});

test("adding a workspace import to Storybook keeps the package resolution stable", () => {
  const lock = (dependencies: Record<string, string>): Partial<Bun.BunLockFile> => ({
    workspaces: {
      "apps/storybook": { dependencies },
      "packages/tokens": { name: "tokens" },
    },
    packages: { tokens: ["tokens@workspace:packages/tokens"] },
  });
  expect(
    hasPackageChange(
      ["bun.lock"],
      () => lock({}),
      () => lock({ tokens: "workspace:*" }),
    ),
  ).toBe(false);
});

test("independent chat workspace edits do not schedule base prereleases", () => {
  expect(
    hasPackageChange(
      ["packages/chat-core/src/index.ts", "packages/chat/src/index.ts"],
      () => ({}),
      () => ({}),
    ),
  ).toBe(false);
  expect(
    hasPackageChange(
      ["packages/chat-core/package.json", "packages/chat/package.json"],
      () => ({ files: ["dist"] }),
      () => ({ files: ["dist", "styles.css"] }),
    ),
  ).toBe(false);
  const lock = (dep: string): Partial<Bun.BunLockFile> => ({
    workspaces: {
      "packages/chat-core": { name: "@kb.ui/chat-core", version: "0.1.0" },
      "packages/chat": { name: "@kb.ui/chat", dependencies: { "@kb.ui/chat-core": dep } },
      "packages/tokens": { name: "@kb.ui/tokens" },
    },
    packages: { "@kb.ui/tokens": ["@kb.ui/tokens@workspace:packages/tokens"] },
  });
  expect(
    hasPackageChange(
      ["bun.lock"],
      () => lock("workspace:*"),
      () => lock("0.1.0"),
    ),
  ).toBe(false);
});

test("a local build dependency keeps its shared transitive resolution in the release check", () => {
  const lock = (version: string): Partial<Bun.BunLockFile> => ({
    workspaces: {
      "apps/storybook": { dependencies: { shared: "*" } },
      "packages/react": { dependencies: { local: "file:../local" } },
    },
    packages: {
      local: ["local@file:../local", { dependencies: { shared: "*" } }],
      shared: [`shared@${version}`, "", {}, "hash"],
    },
  });
  expect(
    hasPackageChange(
      ["bun.lock"],
      () => lock("1"),
      () => lock("2"),
    ),
  ).toBe(true);
});
