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
