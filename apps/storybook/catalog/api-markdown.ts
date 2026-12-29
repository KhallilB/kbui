import { Lexer, type Tokens } from "marked";
import type { ApiBlock } from "./types";

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll("\\|", "|"));
}

export function parseApiSection(guide: string, heading: string, rowName?: string): ApiBlock[] {
  const blocks: ApiBlock[] = [];
  let depth: number | undefined;
  for (const token of Lexer.lex(guide)) {
    if (!depth) {
      if (token.type === "heading" && token.depth <= 2 && token.text === heading)
        depth = token.depth;
      continue;
    }
    if (token.type === "space") continue;
    if (token.type === "heading") {
      if (token.depth <= depth) break;
      blocks.push({ kind: "heading", level: token.depth as 2 | 3 | 4 | 5 | 6, text: token.text });
    } else if (token.type === "code") {
      blocks.push({ kind: "code", text: token.text });
    } else if (token.type === "table") {
      // Markdown renderers pad or truncate ragged rows, but the API contract rejects them.
      const headers = token.header.map((cell: Tokens.TableCell) => cell.text);
      const rows = token.raw.trim().split("\n").slice(2).map(cells);
      if (rows.some((row) => row.length !== headers.length))
        throw new Error(`Malformed API row: ${heading}`);
      const selected = rows.filter((row) => !rowName || row[0]?.replaceAll("`", "") === rowName);
      if (selected.length) blocks.push({ kind: "table", headers, rows: selected });
    } else {
      if (token.raw.trimStart().startsWith("|")) throw new Error(`Malformed API table: ${heading}`);
      for (const paragraph of token.raw.trim().split(/\n\s*\n/))
        blocks.push({ kind: "paragraph", text: paragraph.replaceAll("\n", " ") });
    }
  }
  if (!depth) throw new Error(`Missing canonical API section: ${heading}`);
  if (rowName && !blocks.some((block) => block.kind === "table"))
    throw new Error(`Missing canonical API row: ${rowName}`);
  if (!blocks.length) throw new Error(`Empty canonical API: ${heading} ${rowName ?? ""}`);
  return blocks;
}
