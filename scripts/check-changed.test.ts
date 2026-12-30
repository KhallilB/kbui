import { expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { affectedComponents, changedPaths, plan, readComponents } from "./check-changed";

const sources = {
  Button: [],
  Dialog: [],
  CommandPalette: ["../Dialog/Dialog"],
  ConfirmAction: ["../Dialog/Dialog", "../Button/Button"],
};

const stories = Object.fromEntries(
  Object.keys(sources).map((name) => [name, [`${name}.stories.tsx`]]),
);

test("source, stylesheet, docs and story changes all name their component", () => {
  for (const path of [
    "packages/react/src/components/CommandPalette/CommandPalette.tsx",
    "packages/react/src/components/CommandPalette/CommandPalette.stories.tsx",
    "packages/css/src/components/commandpalette.css",
    "packages/react/docs/components/CommandPalette.md",
  ])
    expect(affectedComponents([path], sources)).toEqual(["CommandPalette"]);
});

test("changing a component also tests the components built on it", () => {
  expect(affectedComponents(["packages/css/src/components/dialog.css"], sources)).toEqual([
    "CommandPalette",
    "ConfirmAction",
    "Dialog",
  ]);
  expect(
    affectedComponents(["packages/react/src/components/Dialog/Dialog.tsx"], {
      ...sources,
      Launcher: ["../CommandPalette/CommandPalette"],
    }),
  ).toContain("Launcher");
  // Collection is not CollectionList.
  expect(
    affectedComponents(["packages/css/src/components/collection.css"], {
      Collection: [],
      Dashboard: ["../CollectionList/CollectionList"],
    }),
  ).toEqual(["Collection"]);
  // Its stories, tests and docs cannot break another component.
  expect(affectedComponents(["packages/react/docs/components/Dialog.md"], sources)).toEqual([
    "Dialog",
  ]);
  expect(
    affectedComponents(["packages/react/src/components/Dialog/Dialog.test.tsx"], sources),
  ).toEqual(["Dialog"]);
});

test("every story file of an affected component runs", () => {
  const files = ["Dialog.placement.stories.tsx", "Dialog.stories.tsx"];
  const steps = plan(
    ["packages/react/src/components/Dialog/Dialog.placement.stories.tsx"],
    sources,
    {
      ...stories,
      Dialog: files,
    },
  );
  for (const step of steps.slice(-2))
    expect(step.command.filter((part) => part.endsWith(".stories.tsx"))).toEqual(
      files.map((file) => `../../packages/react/src/components/Dialog/${file}`),
    );
  const real = readComponents(resolve(import.meta.dir, ".."));
  expect(real.stories.Dialog).toContain("Dialog.placement.stories.tsx");
  expect(real.sources.ConfirmAction).toContain("../Dialog/Dialog");
});

test("unknown and shared files name no component", () => {
  expect(
    affectedComponents(
      ["README.md", "packages/tokens/tokens.json", "packages/css/src/components/removed.css"],
      sources,
    ),
  ).toEqual([]);
});

test("the plan runs browser stories only for affected components", () => {
  const names = (paths: string[]) => plan(paths, sources, stories).map((step) => step.name);
  expect(names(["CONTRIBUTING.md"])).toEqual(["documentation"]);
  const docs = (path: string) =>
    plan([path], sources, stories).find((step) => step.name === "documentation")?.command;
  expect(docs("CONTRIBUTING.md")).toEqual(
    expect.arrayContaining(["scripts/public-audit.test.ts", "scripts/neutrality.test.ts"]),
  );
  expect(docs("packages/react/README.md")).toContain(
    "apps/storybook/stories/component-reference.test.ts",
  );
  expect(names(["templates/component/__Name__.md"])).toEqual(["documentation"]);
  expect(names(["README.md"])).toEqual(["build", "documentation", "examples"]);
  expect(names(["docs/guides/motion.md"])).toContain("examples");
  expect(names(["packages/react/docs/components/Dialog.md"])).toContain("stories");
  expect(names(["README.md", "scripts/check-changed.ts"])).toContain("packages");
  const steps = plan(["packages/css/src/components/dialog.css"], sources, stories);
  expect(steps.map((step) => step.name)).toEqual([
    "build",
    "lint",
    "types",
    "packages",
    "repository",
    "stories",
    "themes",
  ]);
  for (const step of steps.slice(-2)) {
    const files = step.command.filter((part) => part.endsWith(".stories.tsx"));
    expect(files).toEqual(
      ["CommandPalette", "ConfirmAction", "Dialog"].map(
        (name) => `../../packages/react/src/components/${name}/${name}.stories.tsx`,
      ),
    );
    // Browsers share the machine with other work.
    expect(step.command).toContain("--maxWorkers=1");
  }
});

test("changed paths cover commits, edits and new files since the base", () => {
  const directory = mkdtempSync(join(tmpdir(), "kbui-changed-"));
  try {
    const git = (...args: string[]) => {
      const run = Bun.spawnSync(
        [
          "git",
          "-c",
          "user.name=t",
          "-c",
          "user.email=t@example.com",
          "-c",
          "commit.gpgsign=false",
          ...args,
        ],
        { cwd: directory },
      );
      if (run.exitCode !== 0) throw new Error(run.stderr.toString());
    };
    git("init", "-q", "-b", "main");
    for (const name of ["kept", "edited", "committed"]) writeFileSync(join(directory, name), "a");
    git("add", ".");
    git("commit", "-qm", "base");
    git("checkout", "-qb", "work");
    writeFileSync(join(directory, "committed"), "b");
    git("commit", "-qam", "change");
    writeFileSync(join(directory, "edited"), "b");
    mkdirSync(join(directory, "new dir"));
    writeFileSync(join(directory, "new dir/added"), "b");
    expect(changedPaths("main", directory)).toEqual(["committed", "edited", "new dir/added"]);
    expect(() => changedPaths("missing", directory)).toThrow("missing");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("one failed step fails the command and names the step", () => {
  const directory = mkdtempSync(join(tmpdir(), "kbui-changed-"));
  try {
    const git = join(directory, "git");
    writeFileSync(
      git,
      '#!/bin/sh\nif [ "$1" = diff ]; then printf "scripts/check-changed.ts\\0"; fi\n',
    );
    chmodSync(git, 0o755);
    const bun = join(directory, "bun");
    writeFileSync(bun, '#!/bin/sh\n[ "$*" != "$FAIL_COMMAND" ] || { echo broken; exit 1; }\n');
    chmodSync(bun, 0o755);
    const check = (failure: string) => {
      const result = Bun.spawnSync([process.execPath, "scripts/check-changed.ts", "HEAD"], {
        cwd: resolve(import.meta.dir, ".."),
        env: {
          ...process.env,
          PATH: `${directory}:${process.env.PATH}`,
          FAIL_COMMAND: failure,
        },
      });
      return { code: result.exitCode, output: result.stdout.toString() };
    };
    expect(check("").code).toBe(0);
    const lint = check("run lint");
    expect(lint.code).toBe(1);
    expect(lint.output).toContain("FAIL  lint");
    expect(lint.output).toContain("broken");
    const build = check("run build");
    expect(build.code).toBe(1);
    // Later checks would only repeat a build failure.
    expect(build.output).not.toContain("lint");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("shared interaction changes run representative keyboard and overlay stories alongside direct edits", () => {
  for (const path of [
    "packages/react/src/utils/useMergeRefs.ts",
    "packages/react/src/motion/spring.ts",
  ]) {
    const steps = plan([path, "packages/react/docs/components/ConfirmAction.md"], sources, stories);
    for (const step of steps.slice(-2)) {
      expect(step.command).toContain(
        "../../packages/react/src/components/Dialog/Dialog.stories.tsx",
      );
      expect(step.command).toContain(
        "../../packages/react/src/components/Button/Button.stories.tsx",
      );
      expect(step.command).toContain(
        "../../packages/react/src/components/ConfirmAction/ConfirmAction.stories.tsx",
      );
    }
  }
});

test("shared utility changes exercise the components that import the utility", () => {
  const { sources } = readComponents(resolve(import.meta.dir, ".."));
  expect(affectedComponents(["packages/react/src/utils/useClipboard.ts"], sources)).toContain(
    "CopyableText",
  );
  expect(affectedComponents(["packages/react/src/motion/useSpringValue.ts"], sources)).toContain(
    "Switch",
  );
});
test("tracks TS and TSX imports regardless of formatting and ignores comments", () => {
  const root = mkdtempSync(join(tmpdir(), "kbui-helpers-"));
  try {
    const dir = join(root, "packages/react/src/components");
    for (const name of ["Dialog", "Wrapper", "Lazy", "Unrelated"])
      mkdirSync(join(dir, name), { recursive: true });
    writeFileSync(
      join(dir, "Wrapper", "helper.ts"),
      "export { Dialog } from '../Dialog/Dialog'; export const id = <T>(a:T):T => a;",
    );
    writeFileSync(
      join(dir, "Lazy", "View.tsx"),
      "const load = () => import('../Dialog/Dialog'); export const View = () => <div />;",
    );
    writeFileSync(
      join(dir, "Unrelated", "test.ts"),
      '// import { Dialog } from "../Dialog/Dialog"',
    );
    expect(
      affectedComponents(["packages/css/src/components/dialog.css"], readComponents(root).sources),
    ).toEqual(["Dialog", "Lazy", "Wrapper"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
