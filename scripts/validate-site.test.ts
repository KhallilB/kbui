import { afterEach, expect, test } from "bun:test";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const fixtures: string[] = [];
afterEach(() => {
  for (const directory of fixtures.splice(0)) rmSync(directory, { recursive: true, force: true });
});

function validate(stage?: string, failure = "", extra: Record<string, string> = {}) {
  const directory = mkdtempSync(join(tmpdir(), "kbui-validation-"));
  fixtures.push(directory);
  const checkout = join(directory, "checkout");
  symlinkSync(root, checkout, "dir");
  const bin = join(directory, "bin");
  const temporary = join(directory, "tmp");
  const log = join(directory, "commands.log");
  mkdirSync(bin);
  mkdirSync(temporary);
  writeFileSync(log, "");
  for (const command of ["bun", "npm", "node", "python3", "curl"]) {
    const path = join(bin, command);
    writeFileSync(
      path,
      `#!/usr/bin/env bash
set -eu
command="\${0##*/} $*"
printf '%s\\n' "$command" >> "$COMMAND_LOG"
if [[ "$command" == "\${FAIL_COMMAND:-}" ]]; then exit 23; fi
`,
    );
    chmodSync(path, 0o755);
  }
  const mktemp = join(bin, "mktemp");
  writeFileSync(
    mktemp,
    '#!/usr/bin/env bash\nset -eu\nmkdir "$TMPDIR/qa"\nprintf "%s\\n" "$TMPDIR/qa"\n',
  );
  chmodSync(mktemp, 0o755);
  const result = Bun.spawnSync(["bash", "scripts/validate-site.sh", ...(stage ? [stage] : [])], {
    cwd: checkout,
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      PWD: checkout,
      COMMAND_LOG: log,
      FAIL_COMMAND: failure,
      SITE_VALIDATION_PORT: "4175",
      SITE_SHARD: "",
      TMPDIR: temporary,
      ...extra,
    },
  });
  return {
    result,
    commands: readFileSync(log, "utf8").trim().split("\n").filter(Boolean),
    temporary: readdirSync(temporary),
    temporaryRoot: temporary,
  };
}

const suites: Record<string, string[]> = {
  stories: ["bun run test:stories"],
  "stories-default": ["bun run --cwd apps/storybook test --project chromium"],
  "stories-reduced-motion": ["bun run --cwd apps/storybook test --project chromium-reduced-motion"],
  overlays: ["bun run test:overlays"],
  themes: ["bun run --cwd apps/storybook test:themes --maxWorkers=1"],
  responsive: ["bun run --cwd apps/storybook test:site", "bun run --cwd apps/storybook test:a11y"],
  "responsive-desktop": [
    "bun run --cwd apps/storybook test:site --project small-laptop --project small-desktop --project desktop --project forced-colors",
  ],
  "responsive-mobile": [
    "bun run --cwd apps/storybook test:site --project narrow-mobile --project mobile --project tablet",
    "bun run --cwd apps/storybook test:a11y",
  ],
};

const projectsOf = (stages: string[]) =>
  stages
    .flatMap((stage) => suites[stage] ?? [])
    .flatMap((command) => [...command.matchAll(/--project (\S+)/g)].map((match) => match[1]))
    .sort();

test("split story and layout stages together run every Vitest project once", () => {
  const read = (file: string) => readFileSync(join(root, "apps/storybook", file), "utf8");
  const instances = [
    ...read("vitest.config.ts").matchAll(/browser: "chromium",\s+name: "([^"]+)"/g),
  ];
  expect(projectsOf(["stories-default", "stories-reduced-motion"])).toEqual(
    instances.map((match) => match[1]).sort(),
  );
  const viewports = read("vitest.site.config.ts").match(/const viewports = \[([^\]]*)\]/)?.[1];
  expect(projectsOf(["responsive-desktop", "responsive-mobile"])).toEqual(
    [...(viewports ?? "").matchAll(/"([^"]+)"/g)].map((match) => match[1]).sort(),
  );
});

for (const [suite, commands] of Object.entries(suites)) {
  test(`${suite} stage runs only its assigned browser checks`, () => {
    const validation = validate(suite);
    expect(validation.result.exitCode).toBe(0);
    expect(validation.commands).toEqual(commands);
    expect(validation.temporary).toEqual([]);
  });
}

const builtCommands = [
  "npm ci --prefix deployment/site",
  "npm test --prefix deployment/site",
  "bun run --cwd apps/storybook verify:overrides",
  "bun run --cwd apps/storybook build:site",
  "bun scripts/site-stage.ts",
  "bun run --cwd apps/storybook build:internal --output-dir ",
  "bun run --cwd apps/storybook verify:storybook",
  "bun run --cwd apps/storybook verify:recipes",
  "bun run --cwd apps/storybook verify:component-docs",
  "bun run --cwd apps/storybook verify:release",
  "bun run --cwd apps/storybook verify:controls",
  "bun run --cwd apps/storybook verify:resin",
  "bun run --cwd apps/storybook verify:focus",
  "bun run --cwd apps/storybook verify:previews",
  "bun run --cwd apps/storybook verify:chat",
  "npm run build --prefix deployment/site",
  "npm run check --prefix deployment/site",
];

const siteOnly = /verify:(component-docs|release)/;
const builtParts = {
  built: { commands: builtCommands, ports: "python3 - 4175 4176" },
  "built-site": {
    commands: builtCommands.filter((command) => !siteOnly.test(command)),
    ports: "python3 - 4175 4176",
  },
  "built-docs": {
    commands: [...builtCommands.slice(0, 1), ...builtCommands.slice(3, 5), builtCommands[8] ?? ""],
    ports: "python3 - 4175",
  },
  "built-journeys": {
    commands: [...builtCommands.slice(0, 1), ...builtCommands.slice(3, 5), builtCommands[9] ?? ""],
    ports: "python3 - 4175",
  },
};

test("split built stages run their assigned checks in order and cover the full stage once", () => {
  const capture = (stage: keyof typeof builtParts) => {
    const part = builtParts[stage];
    const validation = validate(stage);
    expect(validation.result.exitCode, stage).toBe(0);
    expect(validation.commands[0], stage).toBe(part.ports);
    expect(validation.temporary, stage).toEqual([]);
    const commands = validation.commands
      .filter((command) => /^(bun|npm) /.test(command))
      .map((command) => command.replace(validation.temporaryRoot, "<tmp>"));
    expect(commands, stage).toHaveLength(part.commands.length);
    for (const [index, command] of part.commands.entries())
      expect(commands[index], stage).toStartWith(command);
    return commands;
  };
  const full = capture("built");
  const parts = (["built-site", "built-docs", "built-journeys"] as const).map(capture);
  const shared = [
    "npm ci --prefix deployment/site",
    "bun run --cwd apps/storybook build:site",
    "bun scripts/site-stage.ts",
  ];
  for (const part of [full, ...parts])
    expect(part.filter((command) => shared.includes(command))).toEqual(shared);
  const own = parts.flat().filter((command) => !shared.includes(command));
  expect([...own].sort()).toEqual(full.filter((command) => !shared.includes(command)).sort());
});

test("a shard limits only the suites CI splits", () => {
  for (const [stage, spec] of [
    ["stories-default", "test --project chromium"],
    ["themes", "test:themes --maxWorkers=1"],
    ["built-docs", "verify:component-docs"],
    ["built-journeys", "verify:release"],
  ] as const) {
    const validation = validate(stage, "", { SITE_SHARD: "2/2" });
    expect(validation.result.exitCode).toBe(0);
    const sharded = validation.commands.filter((command) => command.includes("--shard"));
    expect(sharded).toHaveLength(1);
    expect(sharded[0]).toStartWith(`bun run --cwd apps/storybook ${spec} --shard=2/2`);
  }
  const site = validate("built-site", "", { SITE_SHARD: "2/2" });
  expect(site.commands.some((command) => command.includes("--shard"))).toBe(false);
});

test("malformed shards fail before running tools", () => {
  for (const shard of ["2", "a/b", "1/2 --grep x", "3/2", "10/9"]) {
    const validation = validate("built-docs", "", { SITE_SHARD: shard });
    expect(validation.result.exitCode).not.toBe(0);
    expect(validation.commands).toEqual([]);
  }
});

test("journey failures preserve failure and clean temporary files", () => {
  const validation = validate("built-journeys", "bun run --cwd apps/storybook verify:release");
  expect(validation.result.exitCode).toBe(23);
  expect(validation.temporary).toEqual([]);
});

test("built verification failures prevent deployment checks and clean temporary files", () => {
  const validation = validate("built", "bun run --cwd apps/storybook verify:release");
  expect(validation.result.exitCode).toBe(23);
  expect(validation.commands).not.toContain("bun run --cwd apps/storybook verify:controls");
  expect(validation.commands).not.toContain("npm run build --prefix deployment/site");
  expect(validation.temporary).toEqual([]);
});

test("recipe verification failure stops later built-site checks", () => {
  const validation = validate("built", "bun run --cwd apps/storybook verify:recipes");
  expect(validation.result.exitCode).toBe(23);
  expect(validation.commands).not.toContain("bun run --cwd apps/storybook verify:component-docs");
  expect(validation.commands).not.toContain("npm run check --prefix deployment/site");
  expect(validation.temporary).toEqual([]);
});

test("chat verification failure fails built-site validation and cleans temporary files", () => {
  const validation = validate("built-site", "bun run --cwd apps/storybook verify:chat");
  expect(validation.result.exitCode).toBe(23);
  expect(validation.commands).toContain("bun run --cwd apps/storybook verify:chat");
  expect(validation.commands).not.toContain("npm run build --prefix deployment/site");
  expect(validation.commands).not.toContain("npm run check --prefix deployment/site");
  expect(validation.temporary).toEqual([]);
});

test("occupied validation ports stop before building or staging", () => {
  const validation = validate("built", "python3 - 4175 4176");
  expect(validation.result.exitCode).toBe(23);
  expect(validation.commands).toEqual(["python3 - 4175 4176"]);
  expect(validation.temporary).toEqual([]);
});

test("built artifacts use the maintained preview server for staged and QA output", () => {
  const validation = validate("built");
  const servers = validation.commands.filter((command) =>
    command.includes("vite/bin/vite.js preview"),
  );
  expect(servers).toHaveLength(2);
  // The QA folder has already been removed. Resolve the existing parents.
  const outputs = servers.map((command) => {
    const path = command.split("--outDir ")[1];
    if (!path) throw new Error(command);
    const suffix = path.endsWith("/qa") ? "qa" : "deployment/site/public";
    expect(path).toEndWith(`/${suffix}`);
    return join(realpathSync(path.slice(0, -suffix.length)), suffix);
  });
  expect(outputs.sort()).toEqual(
    [
      join(realpathSync(root), "deployment/site/public"),
      join(realpathSync(validation.temporaryRoot), "qa"),
    ].sort(),
  );
  expect(validation.commands.some((command) => command.startsWith("python3 -m http.server"))).toBe(
    false,
  );
});
