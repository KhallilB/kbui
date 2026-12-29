import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  collectReleasedTrains,
  installAssetsForTag,
  publishedPackages,
  releaseProblems,
  releaseTargetsForTag,
} from "./release";

let root: string;

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

const entry = (name: string) => ({
  type: "json",
  path: `packages/${name}/package.json`,
  jsonpath: "$.version",
});

async function writePackage(name: string, fields: Record<string, unknown>) {
  await mkdir(join(root, "packages", name), { recursive: true });
  await writeFile(
    join(root, "packages", name, "package.json"),
    json({ name: `@kb.ui/${name}`, ...fields }),
  );
}

async function writeConfig(extraFiles: unknown[]) {
  await writeFile(
    join(root, "release-please-config.json"),
    json({ packages: { ".": { "extra-files": extraFiles } } }),
  );
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "kbui-release-"));
  await writeFile(
    join(root, "package.json"),
    json({ name: "kbui", private: true, version: "0.3.0" }),
  );
  await writeFile(join(root, ".release-please-manifest.json"), json({ ".": "0.3.0" }));
  await writePackage("tokens", { version: "0.3.0" });
  await writePackage("css", { version: "0.3.0" });
  await writeConfig([entry("tokens"), entry("css")]);
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe("releaseProblems", () => {
  test("accepts packages in lockstep and covered by release-please", async () => {
    expect(await releaseProblems(root)).toEqual([]);
  });

  test("reports a package whose version drifts from the root", async () => {
    await writePackage("css", { version: "0.2.0" });
    expect(await releaseProblems(root)).toEqual([
      "@kb.ui/css is 0.2.0, root is 0.3.0: packages release in lockstep",
    ]);
  });

  test("reports a manifest that drifts from the root", async () => {
    await writeFile(join(root, ".release-please-manifest.json"), json({ ".": "0.2.0" }));
    expect(await releaseProblems(root)).toEqual([
      ".release-please-manifest.json is 0.2.0, root is 0.3.0",
    ]);
  });

  test("reports a published package release-please would not bump", async () => {
    await writePackage("mcp", { version: "0.3.0" });
    expect(await releaseProblems(root)).toEqual([
      "@kb.ui/mcp has no extra-files entry in release-please-config.json",
    ]);
  });

  test("does not count an entry that bumps the wrong field", async () => {
    await writeConfig([entry("tokens"), { ...entry("css"), jsonpath: "$.name" }]);
    expect(await releaseProblems(root)).toEqual([
      "@kb.ui/css has no extra-files entry in release-please-config.json",
    ]);
  });

  test("reports an entry that points at a missing file", async () => {
    await writeConfig([entry("tokens"), entry("css"), entry("gone")]);
    expect(await releaseProblems(root)).toEqual([
      "release-please-config.json extra-files points at missing packages/gone/package.json",
    ]);
  });

  test("ignores private packages", async () => {
    await writePackage("sandbox", { private: true, version: "9.9.9" });
    expect(await releaseProblems(root)).toEqual([]);
  });

  test("accepts an independent package train isolated from root", async () => {
    await writePackage("chat-core", { version: "0.1.0" });
    await writeFile(
      join(root, ".release-please-manifest.json"),
      json({ ".": "0.3.0", "packages/chat-core": "0.1.0" }),
    );
    await writeFile(
      join(root, "release-please-config.json"),
      json({
        "separate-pull-requests": true,
        "always-update": true,
        packages: {
          ".": {
            "exclude-paths": ["packages/chat-core"],
            "extra-files": [entry("tokens"), entry("css")],
          },
          "packages/chat-core": {
            component: "chat-core",
            "include-component-in-tag": true,
          },
        },
      }),
    );
    expect(await releaseProblems(root)).toEqual([]);
  });

  test("rejects an independent package train not excluded from root", async () => {
    await writePackage("chat-core", { version: "0.1.0" });
    await writeFile(
      join(root, ".release-please-manifest.json"),
      json({ ".": "0.3.0", "packages/chat-core": "0.1.0" }),
    );
    await writeFile(
      join(root, "release-please-config.json"),
      json({
        "separate-pull-requests": true,
        "always-update": true,
        packages: {
          ".": { "extra-files": [entry("tokens"), entry("css")] },
          "packages/chat-core": {
            component: "chat-core",
            "include-component-in-tag": true,
          },
        },
      }),
    );
    expect(await releaseProblems(root)).toEqual([
      "@kb.ui/chat-core is an independent train but missing from root exclude-paths",
    ]);
  });

  test("rejects an independent package train whose manifest drifts or collides with root extra-files", async () => {
    await writePackage("chat-core", { version: "0.1.0" });
    await writeFile(
      join(root, ".release-please-manifest.json"),
      json({ ".": "0.3.0", "packages/chat-core": "0.2.0" }),
    );
    await writeFile(
      join(root, "release-please-config.json"),
      json({
        "separate-pull-requests": true,
        "always-update": true,
        packages: {
          ".": {
            "exclude-paths": ["packages/chat-core"],
            "extra-files": [entry("tokens"), entry("css"), entry("chat-core")],
          },
          "packages/chat-core": {
            component: "chat-core",
            "include-component-in-tag": true,
          },
        },
      }),
    );
    expect(await releaseProblems(root)).toEqual([
      ".release-please-manifest.json packages/chat-core is 0.2.0, package is 0.1.0",
      "@kb.ui/chat-core is an independent train and must not be in root extra-files",
    ]);
  });

  test("rejects an independent train missing component or include-component-in-tag", async () => {
    await writePackage("chat-core", { name: "@kb.ui/chat-core", version: "0.1.0" });
    await writeFile(
      join(root, ".release-please-manifest.json"),
      json({ ".": "0.3.0", "packages/chat-core": "0.1.0" }),
    );
    await writeFile(
      join(root, "release-please-config.json"),
      json({
        "include-component-in-tag": false,
        "separate-pull-requests": true,
        "always-update": true,
        packages: {
          ".": {
            "exclude-paths": ["packages/chat-core"],
            "extra-files": [entry("tokens"), entry("css")],
          },
          "packages/chat-core": {},
        },
      }),
    );
    expect(await releaseProblems(root)).toEqual([
      "@kb.ui/chat-core is an independent train and must set component",
      "@kb.ui/chat-core is an independent train and must set include-component-in-tag: true",
    ]);
  });

  test("requires separate, always refreshed release pull requests for independent trains", async () => {
    await writePackage("chat-core", { version: "0.1.0" });
    await writeFile(
      join(root, ".release-please-manifest.json"),
      json({ ".": "0.3.0", "packages/chat-core": "0.1.0" }),
    );
    await writeFile(
      join(root, "release-please-config.json"),
      json({
        packages: {
          ".": {
            "exclude-paths": ["packages/chat-core"],
            "extra-files": [entry("tokens"), entry("css")],
          },
          "packages/chat-core": {
            component: "chat-core",
            "include-component-in-tag": true,
          },
        },
      }),
    );
    expect(await releaseProblems(root)).toEqual([
      "release-please-config.json has independent trains and must set separate-pull-requests: true",
      "release-please-config.json has independent trains and must set always-update: true",
    ]);
  });
});

test("this repository releases in lockstep", async () => {
  expect(await releaseProblems(join(import.meta.dir, ".."))).toEqual([]);
});

test("chat packages isolate their release-please trains and dependency contracts", async () => {
  const repoRoot = join(import.meta.dir, "..");
  const config = await Bun.file(join(repoRoot, "release-please-config.json")).json();
  const manifest = await Bun.file(join(repoRoot, ".release-please-manifest.json")).json();

  expect(config.packages["."]["exclude-paths"]).toEqual(["packages/chat-core", "packages/chat"]);
  // Draft release PRs cannot merge, so neither package publishes until someone marks its PR ready.
  expect(config.packages["packages/chat-core"]).toMatchObject({
    component: "chat-core",
    "include-component-in-tag": true,
    "draft-pull-request": true,
  });
  expect(config.packages["packages/chat"]).toMatchObject({
    component: "chat",
    "include-component-in-tag": true,
    "draft-pull-request": true,
  });

  const corePkg = await Bun.file(join(repoRoot, "packages/chat-core/package.json")).json();
  expect(corePkg.name).toBe("@kb.ui/chat-core");
  expect(corePkg.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(manifest["packages/chat-core"]).toBe(corePkg.version);
  expect(Object.keys(corePkg.dependencies ?? {})).toEqual([]);

  const chatPkg = await Bun.file(join(repoRoot, "packages/chat/package.json")).json();
  expect(chatPkg.name).toBe("@kb.ui/chat");
  expect(chatPkg.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(manifest["packages/chat"]).toBe(chatPkg.version);
  expect(chatPkg.dependencies).toEqual({ "@kb.ui/chat-core": "workspace:*" });
  expect(chatPkg.peerDependencies).toEqual({
    react: ">=19",
    "@kb.ui/react": ">=0.15.0 <1.0.0",
  });
});

describe("release train routing", () => {
  test("routes root vX.Y.Z tags only to lockstep base packages, excluding independent trains", async () => {
    const repoRoot = join(import.meta.dir, "..");
    const { version } = await Bun.file(join(repoRoot, "package.json")).json();
    const target = await releaseTargetsForTag(repoRoot, `v${version}`);
    expect(target).toEqual({
      path: ".",
      tag: `v${version}`,
      version,
      isRoot: true,
      packageDirs: ["packages/css", "packages/react", "packages/tokens"],
      assetNames: [
        `kb.ui-css-${version}.tgz`,
        `kb.ui-react-${version}.tgz`,
        `kb.ui-tokens-${version}.tgz`,
      ],
    });
  });

  test("routes component-prefixed tags only to their configured independent package", async () => {
    const repoRoot = join(import.meta.dir, "..");
    const target = await releaseTargetsForTag(repoRoot, "chat-core-v0.1.0");
    expect(target).toEqual({
      path: "packages/chat-core",
      tag: "chat-core-v0.1.0",
      version: "0.1.0",
      isRoot: false,
      packageDirs: ["packages/chat-core"],
      assetNames: ["kb.ui-chat-core-0.1.0.tgz"],
    });
  });

  test("includes workspace companion tarballs when installing a dependent component release", async () => {
    const repoRoot = join(import.meta.dir, "..");
    const { version: coreVersion } = await Bun.file(
      join(repoRoot, "packages/chat-core/package.json"),
    ).json();
    expect(await installAssetsForTag(repoRoot, `chat-core-v${coreVersion}`)).toEqual([
      { tag: `chat-core-v${coreVersion}`, asset: `kb.ui-chat-core-${coreVersion}.tgz` },
    ]);
    expect(await installAssetsForTag(repoRoot, "chat-v0.1.0")).toEqual([
      { tag: `chat-core-v${coreVersion}`, asset: `kb.ui-chat-core-${coreVersion}.tgz` },
      { tag: "chat-v0.1.0", asset: "kb.ui-chat-0.1.0.tgz" },
    ]);
  });

  test("rejects unknown component tags", async () => {
    const repoRoot = join(import.meta.dir, "..");
    await expect(releaseTargetsForTag(repoRoot, "unknown-v0.1.0")).rejects.toThrow(
      /Unsupported release tag/,
    );
  });

  test("collects root and component releases from release-please outputs", () => {
    expect(
      collectReleasedTrains({
        paths_released: '["packages/chat-core"]',
        "packages/chat-core--release_created": "true",
        "packages/chat-core--tag_name": "chat-core-v0.1.0",
        "packages/chat-core--version": "0.1.0",
      }),
    ).toEqual([
      {
        path: "packages/chat-core",
        tag_name: "chat-core-v0.1.0",
        version: "0.1.0",
        is_root: false,
      },
    ]);

    expect(
      collectReleasedTrains({
        paths_released: '[".","packages/chat-core"]',
        release_created: "true",
        tag_name: "v0.17.1",
        version: "0.17.1",
        "packages/chat-core--release_created": "true",
        "packages/chat-core--tag_name": "chat-core-v0.2.0",
        "packages/chat-core--version": "0.2.0",
      }),
    ).toEqual([
      { path: ".", tag_name: "v0.17.1", version: "0.17.1", is_root: true },
      {
        path: "packages/chat-core",
        tag_name: "chat-core-v0.2.0",
        version: "0.2.0",
        is_root: false,
      },
    ]);
  });
});

test("published packages name their source so npm provenance can verify them", async () => {
  for (const { path, pkg } of await publishedPackages(join(import.meta.dir, ".."))) {
    expect({ name: pkg.name, repository: (pkg as { repository?: unknown }).repository }).toEqual({
      name: pkg.name,
      repository: {
        type: "git",
        url: "git+https://github.com/KhallilB/kbui.git",
        directory: path.replace("/package.json", ""),
      },
    });
  }
});

async function documentedRelease(content: string) {
  await writeFile(join(root, "USAGE.md"), content);
  await writeConfig([entry("tokens"), entry("css"), { type: "generic", path: "USAGE.md" }]);
}

const annotated = (line: string) =>
  `<!-- x-release-please-start-version -->\n${line}\n<!-- x-release-please-end -->\n`;

test("rejects stale versioned documentation before a release", async () => {
  await documentedRelease(annotated("KBUI_VERSION=0.2.0"));
  expect(await releaseProblems(root)).toEqual(["USAGE.md documents 0.2.0, root is 0.3.0"]);
});

test("requires version annotations for release-managed documentation", async () => {
  await documentedRelease("KBUI_VERSION=0.3.0\n");
  expect(await releaseProblems(root)).toEqual(["USAGE.md has no release-version block"]);
});

test("rejects multiple versions per line because the generic updater replaces only one", async () => {
  await documentedRelease(annotated("/v0.3.0/kbui-react-0.3.0.tgz"));
  expect(await releaseProblems(root)).toEqual([
    "USAGE.md has multiple versions on one managed line; use a version variable",
  ]);
});

test("allows historical versions outside managed blocks", async () => {
  await documentedRelease(`Before 0.2.0, setup was different.\n${annotated("KBUI_VERSION=0.3.0")}`);
  expect(await releaseProblems(root)).toEqual([]);
});

test("accepts synchronized documentation after a version bump", async () => {
  await writeFile(join(root, "package.json"), json({ version: "0.4.0" }));
  await writeFile(join(root, ".release-please-manifest.json"), json({ ".": "0.4.0" }));
  await writePackage("tokens", { version: "0.4.0" });
  await writePackage("css", { version: "0.4.0" });
  await documentedRelease(annotated("KBUI_VERSION=0.4.0"));
  expect(await releaseProblems(root)).toEqual([]);
});

test("rejects an empty release-version block", async () => {
  await documentedRelease(annotated("No release version here."));
  expect(await releaseProblems(root)).toEqual(["USAGE.md has no version in its managed blocks"]);
});

test("keeps installation entry points registered with the release updater", async () => {
  const config = await Bun.file(new URL("../release-please-config.json", import.meta.url)).json();
  const paths = config.packages["."]["extra-files"]
    .filter((file: { type: string }) => file.type === "generic")
    .map((file: { path: string }) => file.path);
  expect(paths.sort()).toEqual([
    "README.md",
    "apps/storybook/docs/Introduction.mdx",
    "docs/guides/using-kbui.md",
  ]);
});

test("rejects incomplete and nested annotation blocks", async () => {
  await documentedRelease("<!-- x-release-please-start-version -->\nKBUI_VERSION=0.3.0\n");
  expect(await releaseProblems(root)).toEqual(["USAGE.md has no release-version block"]);
  await documentedRelease(annotated(annotated("KBUI_VERSION=0.3.0")));
  expect(await releaseProblems(root)).toEqual(["USAGE.md has malformed release-version blocks"]);
});

test("documentation commits prepare a release without a manual version footer", async () => {
  const config = await Bun.file(new URL("../release-please-config.json", import.meta.url)).json();
  expect(config["changelog-sections"]).toContainEqual({
    type: "docs",
    section: "Documentation",
    hidden: false,
  });
});
