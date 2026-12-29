import { posix } from "node:path";
import { Lexer, walkTokens } from "marked";
import { publicCopyIssues } from "./public-copy";

export function checkLicense(actual: Buffer | undefined, expected: Buffer) {
  if (!actual) throw new Error("Missing LICENSE");
  if (!actual.equals(expected)) throw new Error("Altered LICENSE");
}

const repository = "https://github.com/KhallilB/kbui/blob/";

export function checkLinks(
  page: string,
  text: string,
  entries: Set<string>,
  inTree: (ref: string, path: string) => boolean,
) {
  const tokens = Lexer.lex(text);
  const links = new Set(Object.values(tokens.links).map((link) => link.href));
  walkTokens(tokens, (token) => {
    if (token.type === "link" || token.type === "image") links.add(token.href);
  });
  for (const href of links) {
    const path = decodeURIComponent(href.split(/[?#]/)[0] ?? "");
    if (!path) continue;
    if (path.startsWith(repository)) {
      const match = /^(main|v\d+\.\d+\.\d+)\/(.+)$/.exec(path.slice(repository.length));
      if (match?.[1] && match[2] && inTree(match[1], match[2])) continue;
    } else if (/^(https?:|mailto:)/i.test(path)) continue;
    else if (
      !path.startsWith("/") &&
      !path.includes("\\") &&
      entries.has(posix.join(posix.dirname(page), path))
    )
      continue;
    throw new Error(`Unresolved documentation link in ${page}`);
  }
}

export function checkMap(file: string, text: string, names: string[]) {
  const map = JSON.parse(text);
  const unsafe = () => new Error(`Unsafe map in ${file}`);
  if (
    map.sourceRoot ||
    !Array.isArray(map.sources) ||
    !Array.isArray(map.sourcesContent) ||
    !map.sources.length ||
    map.sources.length !== map.sourcesContent.length
  )
    throw unsafe();
  for (const [index, source] of map.sources.entries()) {
    const content = map.sourcesContent[index];
    if (
      typeof source !== "string" ||
      typeof content !== "string" ||
      !/^[\w./-]+$/.test(source) ||
      source.startsWith("/") ||
      !posix.join(posix.dirname(file), source).startsWith("src/") ||
      /(?:^|[/.])(?:__tests__|tests?|spec|stories|story|\.storybook|\.internal)(?:[/.]|$)/i.test(
        source,
      ) ||
      /(?:(?:\.internal|\.storybook|__tests__)[\\/]|\.(?:stories|story|test|spec)\.[cm]?[jt]sx?\b|[A-Za-z]:[\\/]Users[\\/])/i.test(
        content,
      ) ||
      publicCopyIssues(`${source}\n${content}`, names).length
    )
      throw unsafe();
  }
}

export function releaseTree(ref: string, version: string, tagged: boolean) {
  if (ref === "main" || (!tagged && ref === `v${version}`)) return "HEAD";
  return `refs/tags/${ref}`;
}
