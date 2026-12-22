import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { affectedComponents, changedPaths, plan } from "./check-changed";

const sources = {
  Button: "",
  Dialog: "",
  CommandPalette: 'import { Dialog } from "../Dialog/Dialog";',
  ConfirmAction:
    'import { Dialog } from "../Dialog/Dialog";\nimport { Button } from "../Button/Button";',
};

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
  // Its stories and tests cannot break another component.
  expect(
    affectedComponents(["packages/react/src/components/Dialog/Dialog.test.tsx"], sources),
  ).toEqual(["Dialog"]);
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
  const names = (paths: string[]) => plan(paths, sources).map((step) => step.name);
  expect(names(["README.md"])).toEqual(["lint", "types", "packages", "repository"]);
  const steps = plan(["packages/css/src/components/dialog.css"], sources);
  expect(steps.map((step) => step.name)).toEqual([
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
    expect(step.command).toContain("--maxWorkers=2");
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
