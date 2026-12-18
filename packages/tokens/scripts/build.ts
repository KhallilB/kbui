import { mkdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildTokens, type TokenTree } from "../src/build";
import tree from "../tokens.json";

const pkgDir = fileURLToPath(new URL("..", import.meta.url));
const dist = new URL("../dist/", import.meta.url);
const distPath = fileURLToPath(dist);

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

const { css, js, dts } = buildTokens(tree as TokenTree);
await writeFile(new URL("tokens.css", dist), css);
await writeFile(new URL("tokens.js", dist), js);
await writeFile(new URL("tokens.d.ts", dist), dts);

const themeBuild = await Bun.build({
  entrypoints: [fileURLToPath(new URL("../src/theme.ts", import.meta.url))],
  outdir: distPath,
  format: "esm",
  target: "browser",
});
if (!themeBuild.success) {
  const details = themeBuild.logs.map((log) => log.message).join("\n");
  throw new Error(`tokens: failed to bundle src/theme.ts\n${details}`);
}

const dtsResult = Bun.spawnSync(["bunx", "tsc", "-p", "tsconfig.build.json"], {
  cwd: pkgDir,
  stderr: "pipe",
  stdout: "pipe",
});
if (dtsResult.exitCode !== 0) {
  const output = `${dtsResult.stdout.toString()}${dtsResult.stderr.toString()}`.trim();
  throw new Error(`tokens: failed to emit dist/theme.d.ts\n${output}`);
}

console.log("tokens: built dist/tokens.{css,js,d.ts} and dist/theme.{js,d.ts}");
