import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { bundle, transform } from "lightningcss";
import valueParser from "postcss-value-parser";
import { walkValues } from "./declarations";

const PALETTE = /^--kb-(?:white|black|gray|blue|red|amber|green|teal)(?:-|$)/i;
export async function componentFiles(src: string): Promise<string[]> {
  const dir = join(src, "components");
  return (await readdir(dir))
    .filter((f) => f.endsWith(".css"))
    .sort()
    .map((f) => join(dir, f));
}

// First comment line is the contract: "/* Anatomy: .kb-x [data-...] > .kb-x-part */".
export async function anatomyRoots(src: string): Promise<string[]> {
  const roots: string[] = [];
  for (const file of await componentFiles(src)) {
    const [first = "", ...rest] = (await readFile(file, "utf8")).split("\n");
    const m = first.match(/^\/\* Anatomy: (\.kb-[a-z0-9-]+)/);
    if (!m) throw new Error(`${file}: first line must be an Anatomy comment`);
    const root = m[1] as string;
    if (!new RegExp(`${root.replace(/\./g, "\\.")}(?![a-z0-9-])`).test(rest.join("\n"))) {
      throw new Error(`${file}: anatomy root ${root} not found in selectors`);
    }
    roots.push(root);
  }
  return roots;
}

// Denylist: palette primitives and raw color literals; other token groups pass.
export function paletteRefsIn(css: string, file: string): string[] {
  const hits: string[] = [];
  walkValues(css, (_, node) => {
    if (node.type === "function") {
      if (node.value.toLowerCase() === "var") {
        const name = node.nodes.find((n) => n.type === "word")?.value;
        if (name && PALETTE.test(name)) hits.push(`${file}: var(${name}`);
      }
      if (/^(rgba?|hsla?|oklch)$/i.test(node.value)) hits.push(`${file}: ${node.value}(`);
    } else if (node.type === "word" && /^#[0-9a-f]{3,8}$/i.test(node.value))
      hits.push(`${file}: ${node.value}`);
  });
  return hits;
}

export async function paletteRefs(src: string): Promise<string[]> {
  const hits: string[] = [];
  for (const file of [join(src, "reset.css"), ...(await componentFiles(src))]) {
    hits.push(...paletteRefsIn(await readFile(file, "utf8"), file));
  }
  return hits;
}

// Restyle-facing properties must read tokens; hairlines (<=2px), zero and em stay literal.
const SKIN_PROP =
  /^(?:font-size|font-weight|(?:min-)?(?:height|width|block-size|inline-size)|padding(?:-[a-z-]+)?|(?:row-|column-)?gap|border-radius|(?:transition|animation)(?:-duration|-timing-function)?)$/;
const EASING = /^(?:ease(?:-in|-out|-in-out)?|linear|step-start|step-end|cubic-bezier|steps)$/;
const WEIGHT = /^(?:\d{3}|bold|bolder|lighter|normal)$/;

export function rawStyleValuesIn(css: string, file: string): string[] {
  const hits: string[] = [];
  walkValues(css, (prop, node) => {
    if (!SKIN_PROP.test(prop)) return false;
    const lit = node.value;
    if (node.type === "function" && lit.toLowerCase() === "var") return false;
    if (node.type !== "word" && node.type !== "function") return;
    const size = valueParser.unit(lit);
    if (size && Number(size.number) !== 0 && size.unit) {
      if (
        size.unit === "rem" ||
        (size.unit === "px" && Number(size.number) > 2) ||
        size.unit === "ms" ||
        size.unit === "s"
      )
        hits.push(`${file}: ${prop}: ${lit}`);
    } else if (EASING.test(lit) || (prop === "font-weight" && WEIGHT.test(lit)))
      hits.push(`${file}: ${prop}: ${lit}`);
  });
  return hits;
}

export async function rawStyleValues(src: string): Promise<string[]> {
  const hits: string[] = [];
  for (const file of [join(src, "reset.css"), ...(await componentFiles(src))]) {
    hits.push(...rawStyleValuesIn(await readFile(file, "utf8"), file));
  }
  return hits;
}

export async function buildCss(src: string, dist: string): Promise<void> {
  await rm(dist, { recursive: true, force: true });
  await mkdir(join(dist, "components"), { recursive: true });
  const bundled = bundle({ filename: join(src, "styles.css"), minify: true });
  await writeFile(join(dist, "styles.css"), bundled.code);
  const single = async (from: string, to: string, layer: string) => {
    const code = await readFile(from);
    const out = transform({ filename: from, code, minify: true });
    await writeFile(to, `@layer ${layer}{${out.code}}`);
  };
  await single(join(src, "reset.css"), join(dist, "reset.css"), "kbui.reset");
  for (const file of await componentFiles(src)) {
    await single(file, join(dist, "components", basename(file)), "kbui.components");
  }
}
