import { writeFileSync } from "node:fs";
import { join } from "node:path";
export function writeExamples(
  directory: string,
  examples: { id: string; code: string; snippet: string }[],
) {
  const files = new Map<string, string>();
  for (const { id, code, snippet } of examples) {
    for (const [name, source] of [
      [`${id}.tsx`, code],
      [`${id}.snippet.tsx`, snippet],
    ] as const) {
      if (files.has(name)) throw new Error(`Duplicate example filename: ${name}`);
      files.set(name, source);
    }
  }
  for (const [name, source] of files) writeFileSync(join(directory, name), source);
}
