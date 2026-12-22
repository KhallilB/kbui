import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Code, tokenizeCode } from "./Code";

describe("Code", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("renders literal inline code without changing case or whitespace", () => {
    const ref = createRef<HTMLElement>();
    const source = '<Widget path="Src/My File.tsx" />';
    render(
      <p>
        Use{" "}
        <Code ref={ref} className="extra" id="inline-example" block={false} title="Example">
          {source}
        </Code>
        .
      </p>,
    );
    expect(ref.current?.tagName).toBe("CODE");
    expect(ref.current?.textContent).toBe(source);
    expect(ref.current).toHaveClass("kb-code", "extra");
    expect(ref.current).toHaveAttribute("title", "Example");
    expect(ref.current).not.toHaveAttribute("data-block");
    expect(screen.getByText(source).children).toHaveLength(0);
  });

  test("auto-switches to block mode on multiline strings or block props", () => {
    const { container, rerender } = render(<Code>{"const a = 1;\nconst b = 2;"}</Code>);
    const root = container.querySelector(".kb-code");
    expect(root).toHaveAttribute("data-block", "");
    expect(container.querySelector("code")?.textContent).toBe("const a = 1;\nconst b = 2;");

    rerender(<Code language="tsx">{"const single = true;"}</Code>);
    expect(container.querySelector(".kb-code")).toHaveAttribute("data-block", "");
    expect(screen.getByText("TSX")).toHaveClass("kb-code-language");

    rerender(<Code title="src/index.ts">{"export {};"}</Code>);
    expect(container.querySelector(".kb-code")).toHaveAttribute("data-block", "");
    expect(screen.getByText("src/index.ts")).toHaveClass("kb-code-title");
  });

  test("highlights TSX, CSS, HTML, JSON, and Shell while preserving exact textContent", () => {
    const tsxSource =
      // biome-ignore lint/suspicious/noTemplateCurlyInString: Fixture tests template syntax as source text.
      '// <Ignored />\nconst label = `Step ${3}`;\nexport function Demo(): ReactNode {\n  return <Button size="sm" onClick={() => save(3)}>save(3)</Button>;\n}';
    const { container, rerender } = render(<Code language="tsx">{tsxSource}</Code>);
    const codeEl = container.querySelector("code");
    expect(codeEl?.textContent).toBe(tsxSource);

    const syntaxSpans = [...container.querySelectorAll<HTMLElement>("[data-syntax]")].map((el) => [
      el.textContent,
      el.dataset.syntax,
    ]);
    expect(syntaxSpans).toContainEqual(["// <Ignored />", "comment"]);
    expect(syntaxSpans).toContainEqual(["const", "keyword"]);
    expect(syntaxSpans).toContainEqual(["export", "keyword"]);
    expect(syntaxSpans).toContainEqual(["function", "keyword"]);
    expect(syntaxSpans).toContainEqual(["Demo", "function"]);
    expect(syntaxSpans).toContainEqual(["ReactNode", "type"]);
    expect(syntaxSpans).toContainEqual(["Button", "tag"]);
    expect(syntaxSpans).toContainEqual(["size", "attribute"]);
    expect(syntaxSpans).toContainEqual(['"sm"', "string"]);
    expect(syntaxSpans).toContainEqual(["onClick", "attribute"]);
    expect(syntaxSpans).toContainEqual(["save", "function"]);
    expect(syntaxSpans).toContainEqual(["3", "number"]);
    expect(syntaxSpans).not.toContainEqual(["Ignored", "tag"]);

    const cssParts = tokenizeCode(
      "/* token rule */\n@media (min-width: 640px) {\n  .kb-code[data-block] {\n    padding: var(--kb-space-4);\n    line-height: 1.65;\n  }\n}",
      "css",
    );
    expect(cssParts.some(([, , kind]) => kind === "comment")).toBe(true);
    expect(cssParts.some(([, , kind]) => kind === "keyword")).toBe(true);
    expect(cssParts.some(([, , kind]) => kind === "tag")).toBe(true);
    expect(cssParts.some(([, , kind]) => kind === "attribute")).toBe(true);
    expect(cssParts.some(([, , kind]) => kind === "function")).toBe(true);
    expect(cssParts.some(([, , kind]) => kind === "number")).toBe(true);

    const htmlParts = tokenizeCode(
      '<!-- banner -->\n<!DOCTYPE html>\n<pre class="kb-code" data-block></pre>',
      "html",
    );
    expect(htmlParts.some(([, , kind]) => kind === "comment")).toBe(true);
    expect(htmlParts.some(([, , kind]) => kind === "keyword")).toBe(true);
    expect(htmlParts.some(([, , kind]) => kind === "tag")).toBe(true);
    expect(htmlParts.some(([, , kind]) => kind === "attribute")).toBe(true);
    expect(htmlParts.some(([, , kind]) => kind === "string")).toBe(true);

    const jsonParts = tokenizeCode(
      '{\n  "name": "@kb.ui/react",\n  "version": 1,\n  "private": false\n}',
      "json",
    );
    expect(jsonParts.some(([, , kind]) => kind === "property")).toBe(true);
    expect(jsonParts.some(([, , kind]) => kind === "string")).toBe(true);
    expect(jsonParts.some(([, , kind]) => kind === "number")).toBe(true);
    expect(jsonParts.some(([, , kind]) => kind === "keyword")).toBe(true);

    const shParts = tokenizeCode('# install\nbun add --exact "$PKG_NAME"', "bash");
    expect(shParts.some(([, , kind]) => kind === "comment")).toBe(true);
    expect(shParts.some(([, , kind]) => kind === "function")).toBe(true);
    expect(shParts.some(([, , kind]) => kind === "attribute")).toBe(true);
    expect(shParts.some(([, , kind]) => kind === "string")).toBe(true);

    rerender(
      <Code language="plain" block>
        {"const raw = 1;"}
      </Code>,
    );
    expect(container.querySelectorAll("[data-syntax]")).toHaveLength(0);

    rerender(
      <Code block tokens={[[0, 5, "keyword"]]}>
        {"const custom = 1;"}
      </Code>,
    );
    const customSpans = [...container.querySelectorAll<HTMLElement>("[data-syntax]")];
    expect(customSpans).toHaveLength(1);
    expect(customSpans[0]?.textContent).toBe("const");
    expect(customSpans[0]?.dataset.syntax).toBe("keyword");
  });

  test("renders line numbers with startLine and highlights specified lines without polluting textContent", () => {
    const snippet = "const first = 1;\nconst second = 2;\nconst third = 3;";
    const { container } = render(
      <Code language="ts" lineNumbers startLine={10} highlightLines={[11]}>
        {snippet}
      </Code>,
    );
    expect(container.querySelector("code")?.textContent).toBe(snippet);
    const numbers = [...container.querySelectorAll<HTMLElement>(".kb-code-line-number")].map(
      (el) => el.dataset.lineNumber,
    );
    expect(numbers).toEqual(["10", "11", "12"]);
    const lines = [...container.querySelectorAll<HTMLElement>(".kb-code-line")];
    expect(lines[0]).not.toHaveAttribute("data-highlighted");
    expect(lines[1]).toHaveAttribute("data-highlighted", "");
    expect(lines[2]).not.toHaveAttribute("data-highlighted");
  });

  test("copies code to clipboard with status feedback and handles copy failure", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const onCopy = vi.fn();
    const snippet = 'import { Code } from "@kb.ui/react";\n\n<Code language="tsx">Hello</Code>';

    render(
      <Code title="Example.tsx" language="tsx" onCopy={onCopy}>
        {snippet}
      </Code>,
    );

    const copyButton = screen.getByRole("button", { name: "Copy code" });
    expect(copyButton).toHaveAttribute("data-copy-state", "idle");
    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(snippet);
      expect(onCopy).toHaveBeenCalledWith(snippet);
      expect(screen.getByRole("button", { name: "Copied" })).toHaveAttribute(
        "data-copy-state",
        "copied",
      );
      expect(screen.getByRole("status")).toHaveTextContent("Code copied to clipboard");
    });

    writeText.mockRejectedValueOnce(new Error("Denied"));
    fireEvent.click(screen.getByRole("button", { name: "Copied" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Copy failed" })).toHaveAttribute(
        "data-copy-state",
        "failed",
      );
    });
  });

  test("supports collapsible code blocks and maxHeight", () => {
    const onCollapsedChange = vi.fn();
    const { container } = render(
      <Code
        title="schema.ts"
        language="ts"
        collapsible
        defaultCollapsed
        maxHeight="16rem"
        onCollapsedChange={onCollapsedChange}
      >
        {"export const a = 1;\nexport const b = 2;\nexport const c = 3;"}
      </Code>,
    );

    const root = container.querySelector<HTMLElement>(".kb-code");
    expect(root).toHaveAttribute("data-collapsible", "");
    expect(root).toHaveAttribute("data-collapsed", "");
    expect(root?.style.getPropertyValue("--_code-max-height")).toBe("16rem");

    const toggle = screen.getByRole("button", { name: "Expand code" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);

    expect(onCollapsedChange).toHaveBeenCalledWith(false);
    expect(root).not.toHaveAttribute("data-collapsed");
    expect(screen.getByRole("button", { name: "Collapse code" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  test("measures collapsible content height into --_code-expanded-max-height for smooth height transitions", () => {
    const originalScrollHeight = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      "scrollHeight",
    );
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      get() {
        return this.classList?.contains("kb-code-pre") ? 284 : 0;
      },
    });
    try {
      const { container } = render(
        <Code title="package.json" language="json" collapsible defaultCollapsed>
          {'{\n  "name": "@kb.ui/react"\n}'}
        </Code>,
      );
      const root = container.querySelector<HTMLElement>(".kb-code");
      expect(root?.style.getPropertyValue("--_code-expanded-max-height")).toBe("284px");
    } finally {
      if (originalScrollHeight) {
        Object.defineProperty(HTMLElement.prototype, "scrollHeight", originalScrollHeight);
      } else {
        // @ts-expect-error restoring prototype property
        delete HTMLElement.prototype.scrollHeight;
      }
    }
  });

  test("supports minLines overall and collapsedLines for collapsible blocks without altering textContent", () => {
    const snippet = "const a = 1;\nconst b = 2;";
    const { container, rerender } = render(
      <Code language="ts" lineNumbers minLines={5}>
        {snippet}
      </Code>,
    );

    const root = container.querySelector<HTMLElement>(".kb-code");
    expect(root).toHaveAttribute("data-block", "");
    expect(root).toHaveAttribute("data-min-lines", "");
    expect(root?.style.getPropertyValue("--_code-min-lines")).toBe("5");

    const lineNumbers = [...container.querySelectorAll(".kb-code-line-number")].map((el) =>
      el.getAttribute("data-line-number"),
    );
    expect(lineNumbers).toEqual(["1", "2", "3", "4", "5"]);
    expect(container.querySelector(".kb-code-content")?.textContent).toBe(snippet);

    rerender(
      <Code language="ts" collapsible defaultCollapsed minLines={6} collapsedLines={3}>
        {snippet}
      </Code>,
    );
    expect(root?.style.getPropertyValue("--_code-min-lines")).toBe("6");
    expect(root?.style.getPropertyValue("--_code-collapsed-lines")).toBe("3");

    rerender(
      <Code language="ts" collapsible defaultCollapsed minLines={4}>
        {snippet}
      </Code>,
    );
    expect(root?.style.getPropertyValue("--_code-min-lines")).toBe("4");
    expect(root?.style.getPropertyValue("--_code-collapsed-lines")).toBe("4");
  });

  test("defaults expand and copy actions to icon-only mode while supporting labeled mode", () => {
    const { container, rerender } = render(
      <Code title="deploy.sh" language="bash" collapsible defaultCollapsed>
        {"bun install\nbun run build\nbun run check"}
      </Code>,
    );
    const root = container.querySelector<HTMLElement>(".kb-code");
    expect(root).toHaveAttribute("data-action-display", "icon");

    const toggle = screen.getByRole("button", { name: "Expand code" });
    const copy = screen.getByRole("button", { name: "Copy code" });
    expect(toggle).toHaveAttribute("title", "Expand code");
    expect(copy).toHaveAttribute("title", "Copy code");
    expect(toggle.querySelector(".kb-code-action-label")).toHaveClass("kb-sr-only");
    expect(copy.querySelector(".kb-code-action-label")).toHaveClass("kb-sr-only");

    rerender(
      <Code title="deploy.sh" language="bash" collapsible defaultCollapsed actionDisplay="labeled">
        {"bun install\nbun run build\nbun run check"}
      </Code>,
    );
    expect(root).toHaveAttribute("data-action-display", "labeled");
    expect(toggle).not.toHaveAttribute("title");
    expect(copy).not.toHaveAttribute("title");
    expect(toggle.querySelector(".kb-code-action-label")).not.toHaveClass("kb-sr-only");
    expect(copy.querySelector(".kb-code-action-label")).not.toHaveClass("kb-sr-only");
  });

  describe("diff", () => {
    const rows = (container: HTMLElement) =>
      [...container.querySelectorAll<HTMLElement>(".kb-code-line")].map((line) => [
        line.dataset.diff ?? "context",
        line.textContent,
      ]);
    const syntax = (container: HTMLElement) =>
      [...container.querySelectorAll<HTMLElement>("[data-syntax]")].map((el) => [
        el.textContent,
        el.dataset.syntax,
      ]);

    test("marks added and removed lines with native semantics and keeps their signs", () => {
      const source = " const a = 1;\n-const b = 2;\n+const b = 3;\n const c = 4;\n";
      const { container } = render(<Code language="diff">{source}</Code>);

      expect(rows(container)).toEqual([
        ["context", " const a = 1;"],
        ["removed", "-const b = 2;"],
        ["added", "+const b = 3;"],
        ["context", " const c = 4;"],
        ["context", ""],
      ]);
      expect(screen.getByRole("deletion")).toHaveTextContent("-const b = 2;");
      expect(screen.getByRole("insertion")).toHaveTextContent("+const b = 3;");
      expect(container.querySelector("code")?.textContent).toBe(source);
      expect(screen.getByText("Diff")).toHaveClass("kb-code-language");
      expect(syntax(container)).toEqual([]);
    });

    test("separates file headers from changed lines that look like them", () => {
      const source = [
        "diff --git a/seed.sql b/seed.sql",
        "index 1f3a..9c2e 100644",
        "--- a/seed.sql",
        "+++ b/seed.sql",
        "@@ -1,3 +1,3 @@ create table",
        "--- old comment",
        "+++ new comment",
        " select 1;",
        "\\ No newline at end of file",
        "diff --git a/b.sql b/b.sql",
        "--- a/b.sql",
        "+++ b/b.sql",
        "@@ -1 +1 @@",
        "-a",
        "+b",
      ].join("\n");
      const { container } = render(<Code language="diff">{source}</Code>);

      expect(rows(container).filter(([kind]) => kind !== "context")).toEqual([
        ["removed", "--- old comment"],
        ["added", "+++ new comment"],
        ["removed", "-a"],
        ["added", "+b"],
      ]);
      expect(syntax(container)).toContainEqual(["@@ -1,3 +1,3 @@", "keyword"]);
      expect(syntax(container)).toContainEqual(["--- a/seed.sql", "comment"]);
      expect(syntax(container)).toContainEqual(["\\ No newline at end of file", "comment"]);
      expect(container.querySelector("code")?.textContent).toBe(source);
    });

    test.each([
      ["omitted counts mean one line", ["@@ -1 +1 @@", "--- old", "+++ new"], ["removed", "added"]],
      [
        "an unfinished old side is still in the hunk",
        ["@@ -1 +1 @@", "+first", "--- old", "+++ extra"],
        ["added", "removed", "added"],
      ],
      [
        "an unfinished new side is still in the hunk",
        ["@@ -1 +1 @@", "-first", "--- more", "+++ new"],
        ["removed", "removed", "added"],
      ],
      [
        "context lines count toward both sides",
        ["@@ -1,2 +1,2 @@", " a", "-b", "+c", "--- a/x", "+++ b/x", "@@ -1 +1 @@", "-d"],
        ["removed", "added", "removed"],
      ],
      ["a lone --- line is a change", ["-a", "--- old", "+b"], ["removed", "removed", "added"]],
      ["file headers may lack a hunk", ["--- a/x", "+++ b/x", "-a", "+b"], ["removed", "added"]],
    ])("%s", (_, source, expected) => {
      const { container } = render(<Code language="diff">{source.join("\n")}</Code>);
      expect(
        rows(container)
          .map(([kind]) => kind)
          .filter((kind) => kind !== "context"),
      ).toEqual(expected);
    });

    test("leaves mail patch messages, statistics and signatures unmarked", () => {
      const patch = (subject: string) => [
        "From 4b825dc642cb6eb9a060e54bf8d69288fbee4904 Mon Sep 17 00:00:00 2001",
        `Subject: ${subject}`,
        "",
        "- raise attempts",
        "---",
        " a.ts | 2 +-",
        "",
        "diff --git a/a.ts b/a.ts",
        "--- a/a.ts",
        "+++ b/a.ts",
        "@@ -1 +1 @@",
        `-${subject}`,
        "+b",
        "-- ",
        "2.39.0",
        "",
      ];
      const source = [...patch("one"), ...patch("two")];
      const changed = (lines: string[]) => {
        const { container, unmount } = render(<Code title="fix.patch">{lines.join("\n")}</Code>);
        const found = rows(container).filter(([kind]) => kind !== "context");
        unmount();
        return found;
      };
      const expected = [
        ["removed", "-one"],
        ["added", "+b"],
        ["removed", "-two"],
        ["added", "+b"],
      ];
      expect(changed(source)).toEqual(expected);
      expect(changed(source.slice(1))).toEqual(expected);
      expect(changed(["+++ note", "- bullet", ...source.slice(4)])).toEqual(expected);
      const log = (sha: string) => [
        `commit ${sha}`,
        "",
        "    Raise",
        "---",
        ...source.slice(5, 13),
      ];
      expect(changed([...log("a".repeat(40)), "", ...log("b".repeat(64))])).toEqual([
        ["removed", "-one"],
        ["added", "+b"],
        ["removed", "-one"],
        ["added", "+b"],
      ]);
      expect(changed(["Subject: Welcome", "-Hello", "+Hi"])).toHaveLength(2);
      expect(changed(["@@ -1 +1 @@", "-a", "+b", "+c", "diff --git a/b b/b"])).toHaveLength(3);
      expect(changed(["-x", "@@ -1 +1 @@", "-a", "+b", "diff --git a/b b/b"])).toHaveLength(3);
      expect(changed(["-- ", "+a"])).toEqual([
        ["removed", "-- "],
        ["added", "+a"],
      ]);
      expect(changed(["@@ -1,2 +0,0 @@", "-- ", "-2.39.0"])).toHaveLength(2);
    });

    test("reads grammar from header paths with spaces, brackets or quotes", () => {
      for (const path of ["b/app/[id]/(shop)/page.ts", "b/my file.ts", '"b/caf\\303\\251.ts"']) {
        const { container, unmount } = render(
          <Code language="diff">{`--- /dev/null\n+++ ${path}\n@@ -0,0 +1 @@\n+const a = 1;`}</Code>,
        );
        expect(syntax(container), path).toContainEqual(["const", "keyword"]);
        unmount();
      }
    });

    test("recovers when a hunk header overstates its line counts", () => {
      const source = [
        "@@ -1,9 +1,9 @@",
        "-a",
        "@@ -20,9 +20,9 @@",
        "+b",
        "diff --git a/x b/x",
        "--- a/x",
        "+++ b/x",
      ].join("\n");
      const { container } = render(<Code language="diff">{source}</Code>);
      expect(rows(container).filter(([kind]) => kind !== "context")).toEqual([
        ["removed", "-a"],
        ["added", "+b"],
      ]);
    });

    test("keeps marking changes past a hunk header that understates its counts", () => {
      const { container } = render(<Code language="diff">{"@@ -1 +1 @@\n-a\n+b\n+c\n-d"}</Code>);
      expect(rows(container).map(([kind]) => kind)).toEqual([
        "context",
        "removed",
        "added",
        "added",
        "removed",
      ]);
    });

    test("highlights each side in its own language without crossing sides", () => {
      const source = [
        " const label = `first",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: Fixture tests template syntax as source text.
        "-old ${1}`;",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: Fixture tests template syntax as source text.
        "+new ${2}`;",
        " return label;",
      ].join("\n");
      const { container } = render(
        <Code language="diff" diffLanguage="ts">
          {source}
        </Code>,
      );
      const found = syntax(container);
      expect(found).toContainEqual(["const", "keyword"]);
      expect(found).toContainEqual(["return", "keyword"]);
      for (const kind of ["removed", "added"]) {
        const sign = container.querySelector(`[data-diff="${kind}"] .kb-code-line-sign`);
        expect(sign).toHaveTextContent(kind === "added" ? "+" : "-");
        expect(sign?.closest("[data-syntax]")).toBeNull();
        // Only the backtick on the context line above makes this text a string.
        expect(
          container.querySelector(`[data-diff="${kind}"] [data-syntax="string"]`),
        ).toHaveTextContent(kind === "added" ? "new" : "old");
      }
      expect(container.querySelector("code")?.textContent).toBe(source);
    });

    test("starts each hunk's grammar fresh and reads context without a leading space", () => {
      const source = "@@ -1 +1 @@\n+/* open\n@@ -9 +9 @@\n+const a = 1;\nconst b = 2;";
      const { container } = render(<Code diffLanguage="ts">{source}</Code>);
      expect(syntax(container).filter(([text]) => text === "const")).toEqual([
        ["const", "keyword"],
        ["const", "keyword"],
      ]);
    });

    test("diffLanguage alone selects a diff, and the title supplies its grammar", () => {
      const source = "-let a = 1;\n+const a = 1;";
      const { container, rerender } = render(<Code diffLanguage="ts">{source}</Code>);
      expect(container.querySelector("[data-diff='added']")).not.toBeNull();
      expect(container.querySelector(".kb-code")).not.toHaveAttribute("difflanguage");

      rerender(
        <Code title="src/a.ts" language="diff">
          {source}
        </Code>,
      );
      expect(syntax(container)).toContainEqual(["const", "keyword"]);

      for (const title of ["fix.patch", "fix.diff"]) {
        rerender(<Code title={title}>{source}</Code>);
        expect(container.querySelector("[data-diff='removed']")).not.toBeNull();
        expect(syntax(container)).toEqual([]);
      }

      rerender(<Code diffLanguage="ts">+const a = 1;</Code>);
      expect(container.querySelector("[data-diff='added']")).not.toBeNull();

      rerender(
        <Code language="ts" diffLanguage="ts">
          {source}
        </Code>,
      );
      expect(container.querySelector("[data-diff]")).toBeNull();
    });

    test("takes each file's grammar from its header unless diffLanguage is set", () => {
      const source = [
        "--- /dev/null",
        "+++ b/styles.css\t2026-01-01",
        "@@ -0,0 +1 @@",
        "+@media print {}",
        "--- a/data.json",
        "+++ /dev/null",
        "@@ -1 +0,0 @@",
        "-true",
        "--- a/Makefile",
        "+++ b/Makefile",
        "@@ -1 +1 @@",
        "-true",
        "+const",
      ].join("\n");
      const changed = (container: HTMLElement) =>
        [...container.querySelectorAll<HTMLElement>("[data-diff] [data-syntax]")].map(
          (el) => el.textContent,
        );
      const { container, rerender } = render(<Code language="diff">{source}</Code>);
      expect(changed(container)).toContain("@media");
      expect(changed(container)).toContain("true");
      expect(changed(container)).not.toContain("const");
      expect(changed(container).filter((text) => text === "true")).toHaveLength(1);

      rerender(<Code diffLanguage="ts">{source}</Code>);
      expect(changed(container)).toContain("const");
      expect(changed(container)).not.toContain("@media");
      expect(changed(container).filter((text) => text === "true")).toHaveLength(2);
    });

    test("combines with line numbers, highlighted lines and custom tokens", () => {
      const { container } = render(
        <Code
          language="diff"
          lineNumbers
          startLine={7}
          highlightLines={[8]}
          tokens={[[1, 2, "type"]]}
        >
          {"-a\n+b\n c"}
        </Code>,
      );
      const lines = [...container.querySelectorAll<HTMLElement>(".kb-code-line")];
      expect(
        lines.map((line) => [
          line.dataset.diff,
          line.dataset.highlighted,
          line.querySelector<HTMLElement>(".kb-code-line-number")?.dataset.lineNumber,
        ]),
      ).toEqual([
        ["removed", undefined, "7"],
        ["added", "", "8"],
        [undefined, undefined, "9"],
      ]);
      expect(syntax(container)).toEqual([["a", "type"]]);
    });

    test("reads numbered diff excerpts and copies the untouched source", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, { clipboard: { writeText } });
      const source = "src/a.ts\n10 | -let a = 1;\r\n11 | +const a = 1;\n";
      const { container, rerender } = render(<Code language="diff">{source}</Code>);
      expect(rows(container).slice(0, 2)).toEqual([
        ["removed", "-let a = 1;\r"],
        ["added", "+const a = 1;"],
      ]);
      expect(syntax(container)).toContainEqual(["const", "keyword"]);

      rerender(
        <Code language="diff" title="Rename helper">
          {source}
        </Code>,
      );
      expect(syntax(container)).toContainEqual(["const", "keyword"]);

      fireEvent.click(screen.getByRole("button", { name: "Copy code" }));
      await waitFor(() => expect(writeText).toHaveBeenCalledWith(source));
    });

    test("tokenizeCode reports hunk and file metadata only", () => {
      expect(tokenizeCode("@@ -1 +1 @@\n-a\n+b", "diff")).toEqual([[0, 11, "keyword"]]);
      expect(tokenizeCode("", "diff")).toEqual([]);
    });
  });
});
