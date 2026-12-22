import type { CodeLanguage } from "./tokenize";

const filePath = /^(?:[a-z]:)?[\p{L}\p{N}_.@+~/\\-]*\.([a-z\d][a-z\d_-]*)$/iu;

const languagesByExtension: Readonly<Record<string, CodeLanguage>> = {
  bash: "bash",
  cjs: "js",
  css: "css",
  cts: "ts",
  diff: "diff",
  htm: "html",
  html: "html",
  js: "js",
  json: "json",
  jsx: "jsx",
  markdown: "markdown",
  md: "markdown",
  mdx: "markdown",
  mjs: "js",
  mts: "ts",
  patch: "diff",
  sh: "sh",
  ts: "ts",
  tsx: "tsx",
};

export function languageForFile(path?: string): CodeLanguage | undefined {
  return languageForExtension(path && filePath.exec(path.trim())?.[1]);
}

export function languageForExtension(name?: string): CodeLanguage | undefined {
  const extension = name?.toLowerCase();
  if (!extension) return undefined;
  return Object.hasOwn(languagesByExtension, extension) ? languagesByExtension[extension] : "plain";
}

export function parseFileExcerpt(sourceLines: string[]) {
  const [path, firstLine] = sourceLines;
  if (path === undefined || firstLine === undefined) return undefined;
  const title = path.trim();
  const language = languageForFile(title);
  if (!language) return undefined;

  const lines: string[] = [];
  const numbers: number[] = [];
  let previous = 0;

  for (let index = 1; index < sourceLines.length; index++) {
    const line = sourceLines[index] ?? "";
    if (line === "" && index === sourceLines.length - 1 && numbers.length > 0) {
      lines.push(line);
      break;
    }
    const match = /^[ \t]*(\d+)[ \t]*\| ?([\s\S]*)$/.exec(line);
    if (!match || match[2] === undefined) return undefined;
    const number = Number(match[1]);
    if (!Number.isSafeInteger(number) || number <= previous) return undefined;

    numbers.push(number);
    lines.push(match[2]);
    previous = number;
  }

  return { title, language, lines, numbers };
}
