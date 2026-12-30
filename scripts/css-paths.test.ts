import { expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("CSS builds identically in a path with spaces", () => {
  const temp = mkdtempSync(join(tmpdir(), "kbui-css-"));
  const packages = join(import.meta.dir, "../packages");
  try {
    const build = (dir: string) => {
      const css = join(temp, dir, "css");
      mkdirSync(css, { recursive: true });
      for (const path of ["src", "scripts"])
        cpSync(join(packages, "css", path), join(css, path), { recursive: true });
      symlinkSync(join(packages, "css/node_modules"), join(css, "node_modules"), "dir");
      symlinkSync(join(packages, "tokens"), join(temp, dir, "tokens"), "dir");
      const result = Bun.spawnSync([process.execPath, "scripts/build.ts"], { cwd: css });
      expect(result.exitCode, result.stderr.toString()).toBe(0);
      return readFileSync(join(css, "dist/styles.css"), "utf8");
    };
    const plain = build("plain");
    expect(plain).toContain(".kb-button");
    expect(build("with spaces")).toBe(plain);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
