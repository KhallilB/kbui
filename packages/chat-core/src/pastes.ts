const LONG_PASTE_LINES = 12;
const LONG_PASTE_CHARS = 1200;

export interface DraftPaste {
  readonly id: string;
  readonly text: string;
  readonly summary: string;
}

const linesIn = (text: string): number => text.trimEnd().split("\n").length;

const formatCount = (n: number, unit: string): string => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** Reports whether pasted text exceeds 12 lines or 1,200 chars, ignoring trailing blank lines. */
export function isLongPaste(text: string): boolean {
  const trimmed = text.trimEnd();
  return trimmed.split("\n").length > LONG_PASTE_LINES || trimmed.length > LONG_PASTE_CHARS;
}

/** Formats a paste summary as a line count over 12 lines or a word count otherwise. */
export function sizeOf(text: string): string {
  const lines = linesIn(text);
  if (lines > LONG_PASTE_LINES) return formatCount(lines, "line");
  return formatCount(text.match(/\S+/g)?.length ?? 0, "word");
}
