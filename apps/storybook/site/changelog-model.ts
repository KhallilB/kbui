import { type ReleaseCopy, releaseNotes } from "./release-notes.ts";

export type Release = {
  version: string;
  date: string;
  compareUrl?: string | undefined;
  breaking: string[];
  components: string[];
  improvements: string[];
  fixes: string[];
};
type Changes = Pick<Release, "breaking" | "components" | "improvements" | "fixes">;

const heading = /^## \[?([^\]\s]+)\]?(?:\(([^)]+)\))? \((\d{4}-\d{2}-\d{2})\)$/;
const entry = /^\* (?:\*\*([^*]+):\*\* )?(.+)$/;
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
  for (const line of markdown.split("\n")) {
    const release = heading.exec(line);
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
      kind = undefined;
      continue;
    }
    if (line.startsWith("### ")) {
      kind = sectionKind[line.slice(4).trim()];
      continue;
    }
    const current = releases.at(-1);
    const change = entry.exec(line);
    if (!current || !kind || !change) continue;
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
  return releases;
}

export function releaseHeadline({ components, version }: Changes & { version?: string }): string {
  const copy = version ? releaseNotes[version] : undefined;
  if (copy) return copy.title;
  if (components.length) {
    if (components.length === 1) return components[0] ?? "";
    if (components.length === 2) return components.join(" and ");
    if (components.length === 3) return `${components.slice(0, 2).join(", ")} and ${components[2]}`;
    return `${components.slice(0, 3).join(", ")} and ${components.length - 3} more`;
  }
  return "Release notes";
}

export function releaseCopy(release: Changes & { version?: string }): Required<ReleaseCopy> {
  const edited = release.version ? releaseNotes[release.version] : undefined;
  const highlights = [
    ...(release.components.length ? [`New components: ${release.components.join(", ")}.`] : []),
    ...release.improvements,
    ...release.fixes,
  ].map((text) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/`([^`]+)`/g, "$1"));
  return {
    title: releaseHeadline(release),
    highlights: edited?.highlights.length
      ? edited.highlights
      : highlights.length
        ? highlights
        : ["Maintenance release. See the full history on GitHub."],
    upgrade: edited?.upgrade?.length ? edited.upgrade : release.breaking,
  };
}
