import { Lexer } from "marked";
import type { Release } from "../site/changelog-model";

const heading = /^\[?([^\]\s]+)\]?(?:\(([^)]+)\))? \((\d{4}-\d{2}-\d{2})\)$/;
const entry = /^(?:\*\*([^*]+):\*\* )?(.+)$/;
const internalScopes = new Set(["build", "ci", "release", "test"]);
const sectionKind: Record<string, "breaking" | "feature" | "fixes"> = {
  "⚠ BREAKING CHANGES": "breaking",
  Features: "feature",
  "Performance Improvements": "feature",
  "Bug Fixes": "fixes",
};

// An addition to an existing component belongs in improvements.
function addedComponents(text: string, known: ReadonlySet<string>): string[] {
  const subject = text.split(/ (?:with|for) /, 1)[0];
  if (!subject || subject.includes(" to ")) return [];
  const match = /^add (?:[a-z]+ )*?([A-Z][\w, ]*)$/.exec(subject);
  // "Stack layout component" and "Settings layout intents" name Stack and Settings.
  const names =
    match?.[1]
      ?.split(/, | and /)
      .map((name) => name.replace(/(?: layout)? (?:component|intent)s?$/, "")) ?? [];
  return names.length && names.every((name) => known.has(name)) ? names : [];
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function parseChangelog(markdown: string, components: readonly string[]): Release[] {
  const known = new Set(components);
  const releases: Release[] = [];
  let kind: (typeof sectionKind)[string] | undefined;
  for (const block of Lexer.lex(markdown)) {
    if (block.type === "heading") {
      kind = block.depth === 3 ? sectionKind[block.text] : undefined;
      const release = block.depth === 2 && heading.exec(block.text);
      if (release) {
        const [, version = "", compareUrl, date = ""] = release;
        releases.push({
          version,
          date,
          compareUrl,
          breaking: [],
          components: [],
          improvements: [],
          fixes: [],
        });
      }
      continue;
    }
    const current = releases.at(-1);
    if (!current || !kind || block.type !== "list") continue;
    for (const item of block.items) {
      const change = entry.exec(item.text.replace(/\n\s*/g, " "));
      if (!change) continue;
      const [, scope = "", raw = ""] = change;
      if (kind !== "breaking" && scope.split(",").some((part) => internalScopes.has(part.trim())))
        continue;
      const text = raw.replace(/\s*\(\[[0-9a-f]{7,}\]\(.*$/, "").trim();
      const added = kind === "feature" ? addedComponents(text, known) : [];
      const target =
        kind === "breaking"
          ? current.breaking
          : kind === "fixes"
            ? current.fixes
            : current.improvements;
      if (added.length) {
        for (const name of added)
          if (!current.components.includes(name)) current.components.push(name);
      } else if (!target.includes(sentence(text))) target.push(sentence(text));
    }
  }
  return releases;
}
