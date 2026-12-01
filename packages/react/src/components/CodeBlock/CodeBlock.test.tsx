import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { CodeBlock } from "./CodeBlock";

afterEach(() => vi.unstubAllGlobals());
describe("CodeBlock", () => {
  test.each([
    ["config/WEBHOOK.JSON", "JSON", '{"event": true}', "property"],
    ["scripts/deploy.sh", "Shell", "# Deploy\nbun run build", "comment"],
    ["src/Widget.tsx", "TSX", "<Widget />", "tag"],
    ["docs/guide.md", "Markdown", "## Design principles", "keyword"],
  ])("infers the language from %s", (title, label, source, syntax) => {
    const { container } = render(<CodeBlock title={title}>{source}</CodeBlock>);
    expect(screen.getByText(label)).toHaveClass("kb-code-language");
    expect(container.querySelector(`[data-syntax="${syntax}"]`)).toBeInTheDocument();
    expect(container.querySelector("code")?.textContent).toBe(source);
  });

  test("respects explicit plain text and avoids highlighting unknown file types as TSX", () => {
    const source = "this is a reference for new contributors";
    const { container, rerender } = render(
      <CodeBlock title="docs/notes.md" language="plain">
        {source}
      </CodeBlock>,
    );
    expect(screen.queryByText("Markdown")).toBeNull();
    expect(container.querySelector("[data-syntax]")).toBeNull();
    rerender(<CodeBlock title="docs/notes.unknown">{source}</CodeBlock>);
    expect(container.querySelector("[data-syntax]")).toBeNull();
    expect(container.querySelector("code")?.textContent).toBe(source);
  });

  test("presents a numbered Markdown excerpt with its path and source lines, and copies the input", async () => {
    const value = "docs/guide.md\r\n8| ## Design principles\r\n28| 1. Read `config.json`\r\n";
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText: write } });
    const { container } = render(<CodeBlock highlightLines={[28]}>{value}</CodeBlock>);
    expect(screen.getByRole("region", { name: "docs/guide.md" })).toBeInTheDocument();
    expect(screen.getByText("Markdown")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Design principles", level: 2 })).toHaveClass(
      "kb-heading",
    );
    expect(
      Array.from(container.querySelectorAll("[data-line-number]"), (line) =>
        line.getAttribute("data-line-number"),
      ),
    ).toEqual(["8", "28"]);
    const inline = screen.getByText("config.json", { selector: "code" });
    expect(inline).toHaveClass("kb-code");
    expect(inline.closest("pre, code code")).toBeNull();
    expect(
      container.querySelector("[data-highlighted] [data-line-number='28']"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy code" }));
    await screen.findByRole("button", { name: "Copied" });
    expect(write).toHaveBeenCalledExactlyOnceWith(value);
  });

  test("keeps fenced examples and HTML literal inside a Markdown excerpt", () => {
    const value = [
      "docs/guide.md",
      "3| ```bash",
      "4| # comment with `ticks`",
      "5| ```",
      "8| <strong>Literal HTML</strong>",
    ].join("\n");
    const { container } = render(<CodeBlock>{value}</CodeBlock>);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("# comment with `ticks`")).toHaveAttribute(
      "data-document-line",
      "literal",
    );
    expect(screen.getByText("<strong>Literal HTML</strong>")).toBeVisible();
    expect(container.querySelector("strong, code")).toBeNull();
  });

  test("leaves mixed source and custom token offsets intact", () => {
    const value = "docs/guide.md\n8| Design principles\nAn unnumbered sentence";
    const { container, rerender } = render(<CodeBlock>{value}</CodeBlock>);
    expect(container.querySelector("code")?.textContent).toBe(value);
    expect(container.querySelector("[data-line-number]")).toBeNull();

    const numbered = "docs/guide.md\n8| Design principles";
    rerender(<CodeBlock tokens={[[0, 13, "property"]]}>{numbered}</CodeBlock>);
    expect(container.querySelector("code")?.textContent).toBe(numbered);
    expect(screen.getByText("docs/guide.md")).toHaveAttribute("data-syntax", "property");
  });

  test("forces block semantics for single lines and copies original source", async () => {
    const value = "  bun run check\r\n# 東京\n";
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText: write } });
    const ref = createRef<HTMLDivElement>();
    const { container, rerender } = render(
      <CodeBlock ref={ref} title="Terminal" language="bash" lineNumbers highlightLines={[2]}>
        {value}
      </CodeBlock>,
    );
    expect(ref.current).toHaveClass("kb-code", "kb-codeblock");
    expect(ref.current).toHaveAttribute("data-block", "");
    expect(container.querySelector("code")?.textContent).toBe(value);
    fireEvent.click(screen.getByRole("button", { name: "Copy code" }));
    await screen.findByRole("button", { name: "Copied" });
    expect(write).toHaveBeenCalledExactlyOnceWith(value);
    rerender(<CodeBlock>single line</CodeBlock>);
    expect(ref.current).toBeNull();
    expect(container.querySelector(".kb-codeblock")).toHaveAttribute("data-block", "");
  });

  test("keeps full source copyable while collapsed and supports controlled expansion", async () => {
    const value = "one\ntwo\nthree\nfour";
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText: write } });
    const change = vi.fn();
    render(
      <CodeBlock collapsible collapsed collapsedLines={2} onCollapsedChange={change}>
        {value}
      </CodeBlock>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Expand code" }));
    expect(change).toHaveBeenCalledExactlyOnceWith(false);
    expect(screen.getByRole("button", { name: "Expand code" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy code" })));
    expect(write).toHaveBeenCalledExactlyOnceWith(value);
  });

  test("exposes accessible scroll region, disabled state and copy-free mode", () => {
    const { rerender } = render(
      <CodeBlock title="Configuration" disabled>
        {"long line"}
      </CodeBlock>,
    );
    expect(screen.getByRole("region", { name: "Configuration" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("button", { name: "Copy code" })).toBeDisabled();
    rerender(<CodeBlock copyable={false}>{"long line"}</CodeBlock>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
