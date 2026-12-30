import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { extractDocumentationExamples, loadDocumentationExamples } from "../catalog/documentation";

const example =
  'import { Button } from "@kb.ui/react";\nexport function App() { return <Button>Save</Button>; }\n';

test("extracts complete React modules from installation documentation", () => {
  const markdown = `# Usage\n\n\`\`\`tsx\n${example}\`\`\`\n`;
  expect(extractDocumentationExamples(markdown)).toEqual([example]);
});

test("leaves contextual fragments and other languages out of module checks", () => {
  expect(
    extractDocumentationExamples(
      "```tsx\n<Button onClick={save}>Save</Button>\n```\n```bash\nbun add package\n```",
    ),
  ).toEqual([]);
});

test("does not treat prose inside a comment as module declarations", () => {
  expect(
    extractDocumentationExamples(
      "```tsx\n// import and export function describe a module\n<Button>Save</Button>\n```",
    ),
  ).toEqual([]);
});

test("rejects broken syntax in a complete documented module", () => {
  expect(() =>
    extractDocumentationExamples(
      '```tsx\nimport { Button } from "@kb.ui/react";\nexport function App( {\n```',
    ),
  ).toThrow();
});

test("includes complete API and specialized-guide examples in compilation", () => {
  const examples = loadDocumentationExamples(resolve(import.meta.dir, "../../.."));
  expect(examples.some(({ code }) => code.includes("__pkg__"))).toBe(false);
  const paper = readFileSync(new URL("../themes/PaperReview.tsx", import.meta.url), "utf8");
  expect(examples.some(({ code }) => code === paper)).toBe(true);
  for (const path of [
    "packages/react/README.md",
    "packages/react/docs/components/Input.md",
    "packages/react/docs/components/Button.md",
    "docs/guides/layout.md",
    "docs/guides/motion.md",
    "docs/guides/typography.md",
    "docs/guides/number-fields.md",
    "docs/guides/file-inputs.md",
    "docs/guides/forms-and-overlays.md",
  ])
    expect(
      examples.some((example) => example.id.includes(path.replaceAll(/[^a-z0-9]/gi, "-"))),
    ).toBe(true);
});

test("checks tilde fences and skips literal nested examples", () => {
  const expected = example.replace("Save", "Go");
  const markdown = [
    "~~~~md",
    "```tsx",
    example.trimEnd(),
    "```",
    "~~~~",
    "",
    "~~~tsx",
    expected.trimEnd(),
    "~~~",
  ].join("\n");
  expect(extractDocumentationExamples(markdown)).toEqual([expected]);
});

test("checks examples nested under list items", () => {
  const nested = example
    .trimEnd()
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
  expect(extractDocumentationExamples(`- Usage\n\n  ~~~tsx\n${nested}\n  ~~~`)).toEqual([example]);
});
