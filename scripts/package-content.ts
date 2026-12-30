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

export type DependencyManifest = {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
};

const DEP_FIELDS = ["dependencies", "peerDependencies", "optionalDependencies"] as const;
const CHAT_PATH_RE = /(?:^|\/)(?:chat|chat-core|kb-chat)(?:[-/.]|$)/i;
const CHAT_SPECIFIER_RE = /^@kb\.ui\/chat(?:-core)?(?:\/|$)/;
const CHAT_CSS_RE = /(?:\.kb-chat\b|--kb-chat-)/;
const CHAT_TEXT_RE = /(?:@kb\.ui\/chat(?:-core)?|\bkb-chat(?:-[a-z0-9-]+)?\b)/;
const REACT_DOM_RE =
  /(?:(?:from|require\(|import\()\s*["'](?:react(?:-dom)?(?:\/[^"']*)?|@kb\.ui\/react(?:\/[^"']*)?)["']|\/\/\/\s*<reference\s+(?:lib=["']dom["']|types=["']react(?:-dom)?["'])|\b(?:window|document)\.[A-Za-z_$]|\b(?:HTMLElement|SVGElement|HTMLInputElement|HTMLTextAreaElement|HTMLButtonElement|DOMParser|ResizeObserver|MutationObserver|IntersectionObserver)\b)/;

export const isChatPath = (path: string) => CHAT_PATH_RE.test(path);

export function checkChatCssAbsence(file: string, css: string) {
  if (CHAT_CSS_RE.test(css)) throw new Error(`Unexpected chat CSS in ${file}`);
}

export function checkChatCorePackage(
  manifest: DependencyManifest,
  externalImports: readonly string[],
  files: ReadonlyMap<string, string>,
) {
  for (const field of DEP_FIELDS) {
    const keys = Object.keys(manifest[field] ?? {});
    if (keys.length) throw new Error(`@kb.ui/chat-core has runtime ${field}: ${keys.join(", ")}`);
  }
  if (externalImports.length)
    throw new Error(`@kb.ui/chat-core has external imports: ${externalImports.join(", ")}`);
  for (const [file, content] of files) {
    if (REACT_DOM_RE.test(content))
      throw new Error(`@kb.ui/chat-core has React/DOM reference in ${file}`);
  }
}

export function checkNoChatInReactPackage(
  manifest: DependencyManifest,
  entries: readonly string[],
  externalImports: readonly string[],
  files: ReadonlyMap<string, string>,
) {
  for (const field of DEP_FIELDS) {
    for (const dep of Object.keys(manifest[field] ?? {})) {
      if (CHAT_SPECIFIER_RE.test(dep))
        throw new Error(`@kb.ui/react declares chat dependency ${dep}`);
    }
  }
  for (const entry of entries) {
    if (isChatPath(entry)) throw new Error(`@kb.ui/react tarball contains chat entry ${entry}`);
  }
  for (const spec of externalImports) {
    if (CHAT_SPECIFIER_RE.test(spec)) throw new Error(`@kb.ui/react imports chat package ${spec}`);
  }
  for (const [file, content] of files) {
    if (file.endsWith(".css")) checkChatCssAbsence(file, content);
    else if (file !== "dist/check-versions.js" && CHAT_TEXT_RE.test(content))
      throw new Error(`@kb.ui/react ships chat code in ${file}`);
  }
}
