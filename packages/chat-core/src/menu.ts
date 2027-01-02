export type MenuKind = "@" | "/";

export interface MenuMatch {
  readonly kind: MenuKind;
  readonly query: string;
  readonly from: number;
  readonly to: number;
}

export interface MenuEntry {
  readonly id?: string | undefined;
  readonly label: string;
  readonly insert?: string | undefined;
}

export interface PickMenuResult {
  readonly text: string;
  readonly cursor: number;
}

const MAX_MENU_MATCHES = 6;

const clamp = (value: number, max: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.min(max, Math.trunc(value))) : max;

const isSpace = (ch: string): boolean => /\s/.test(ch);

/** Detects an active @ mention (at start or after whitespace) or / command (index 0 only). */
export function menuAt(text: string, cursor: number): MenuMatch | null {
  const pos = clamp(cursor, text.length);
  let from = pos;
  while (from > 0 && !isSpace(text[from - 1] ?? "")) from -= 1;
  if (from === pos) return null;
  const kind = text[from];
  if (kind === "@" || (kind === "/" && from === 0)) {
    let to = pos;
    while (to < text.length && !isSpace(text[to] ?? "")) to += 1;
    return { kind, query: text.slice(from + 1, pos), from, to };
  }
  return null;
}

/** Matches entries by case-insensitive word-start prefix in host order, capped at 6. */
export function menuMatches<T extends MenuEntry>(
  entries: readonly T[],
  query: string,
): readonly T[] {
  const prefix = query.toLowerCase();
  if (prefix.length === 0) return entries.slice(0, MAX_MENU_MATCHES);
  const matches: T[] = [];
  for (const entry of entries) {
    const words = [entry.label, ...entry.label.split(/[\s/_-]+/)];
    if (words.some((word) => word.length > 0 && word.toLowerCase().startsWith(prefix))) {
      matches.push(entry);
      if (matches.length === MAX_MENU_MATCHES) break;
    }
  }
  return matches;
}

/** Replaces the matched menu token with the picked entry and returns updated text and cursor. */
export function pickMenu(text: string, match: MenuMatch, entry: MenuEntry): PickMenuResult {
  const from = clamp(match.from, text.length);
  const to = Math.max(from, clamp(match.to, text.length));
  const before = text.slice(0, from);
  const after = text.slice(to);
  const raw = entry.insert ?? entry.label;
  const inserted =
    match.kind === "@"
      ? after.startsWith(" ")
        ? raw
        : `${raw} `
      : raw.startsWith("/")
        ? raw
        : `/${raw}`;
  return {
    text: `${before}${inserted}${after}`,
    cursor: from + inserted.length,
  };
}
