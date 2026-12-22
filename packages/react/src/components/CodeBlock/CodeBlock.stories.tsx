import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { CodeBlock } from "./CodeBlock";

const meta = {
  title: "Components/CodeBlock",
  component: CodeBlock,
  tags: ["autodocs"],
  args: { title: "Terminal", language: "bash", children: "bun add @kb.ui/react" },
} satisfies Meta<typeof CodeBlock>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Source: Story = {
  args: {
    title: "src/RequestReference.tsx",
    language: "tsx",
    lineNumbers: true,
    highlightLines: [5],
    children: `import { CopyableText } from "@kb.ui/react";

export function RequestReference() {
  return (
    <CopyableText label="Request ID" value="req_A7k2" copyLabel="Copy ID" />
  );
}`,
  },
};
export const Configuration: Story = {
  args: {
    title: "webhook.json",
    language: undefined,
    lineNumbers: true,
    children:
      '{\n  "event": "deployment.ready",\n  "environment": "production",\n  "url": "https://example.com/hooks/deployments"\n}',
  },
};
export const DocumentExcerpt: Story = {
  args: {
    title: undefined,
    language: undefined,
    children: [
      "docs/context-harness-design.md",
      "8| # Native Token-Efficient Context Harness",
      "14| Read the context you need without loading the whole repository.",
      "28| ## Design principles",
      "36| Keep source references exact and use `maxTokens` to bound each excerpt.",
      "62| ## Core specification",
      "64| 1. Zero-dependency code outliner (`src/tasks/code-outliner.ts`)",
      "79| 2. Heading-targeted section slicer (`src/docs/section-slicer.ts`)",
      "88| 3. Deterministic budget allocator",
    ].join("\n"),
  },
  play: async ({ canvasElement }) => {
    const viewport = within(canvasElement).getByRole("region", {
      name: "docs/context-harness-design.md",
    });
    const root = canvasElement.querySelector<HTMLElement>(".kb-codeblock");
    if (!root) throw new Error("Missing code block");
    await expect(within(root).getByText("Markdown")).toBeVisible();
    await expect(
      within(viewport).getByRole("heading", { name: "Design principles" }),
    ).toBeVisible();
    await expect(within(viewport).getByText("maxTokens", { selector: "code" })).toBeVisible();
    const width = root.style.inlineSize;
    try {
      for (const size of [288, 640]) {
        root.style.inlineSize = `${size}px`;
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
        expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.clientWidth);
      }
    } finally {
      root.style.inlineSize = width;
    }
  },
};
const gitDiff = `diff --git a/src/retry.ts b/src/retry.ts
index 4b825dc..9f3c1a2 100644
--- a/src/retry.ts
+++ b/src/retry.ts
@@ -1,5 +1,6 @@
 export const retry = {
-  attempts: 1,
+  attempts: 3,
+  backoff: "exponential",
   timeout: 5_000,
 };
 
diff --git a/src/banner.css b/src/banner.css
--- a/src/banner.css
+++ b/src/banner.css
@@ -8,3 +8,3 @@ .banner
 .banner {
-  color: red;
+  color: var(--kb-color-danger);
 }
`;
export const Diff: Story = {
  args: {
    title: "Review before you merge",
    language: "diff",
    lineNumbers: true,
    highlightLines: [9],
    children: gitDiff,
  },
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>(".kb-codeblock");
    const added = root?.querySelector<HTMLElement>("[data-diff='added']:not([data-highlighted])");
    const removed = root?.querySelector<HTMLElement>("[data-diff='removed']");
    const context = root?.querySelector<HTMLElement>(".kb-code-line:not([data-diff])");
    if (!root || !added || !removed || !context) throw new Error("Missing diff rows");
    expect(root.querySelectorAll("[data-diff='added']")).toHaveLength(3);
    expect(root.querySelectorAll("[data-diff='removed']")).toHaveLength(2);
    expect(root.querySelector("code")?.textContent).toBe(gitDiff);

    const paint = (row: HTMLElement) => getComputedStyle(row).backgroundColor;
    await waitFor(() => {
      expect(new Set([paint(added), paint(removed), paint(context)]).size).toBe(3);
    });
    const resting = paint(added);
    await userEvent.hover(added);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(paint(added)).toBe(resting);
    await userEvent.unhover(added);
  },
};
export const Collapsible: Story = {
  args: {
    title: "scripts/deploy.sh",
    collapsible: true,
    defaultCollapsed: true,
    collapsedLines: 3,
    lineNumbers: true,
    children:
      "#!/usr/bin/env bash\nset -euo pipefail\n\nbun install --frozen-lockfile\nbun run check\nbun run build\n\n# Inspect build output before deployment.\nls dist",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: "Expand code" });
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button);
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByRole("region", { name: "scripts/deploy.sh" })).toHaveAttribute(
      "tabindex",
      "0",
    );
    await userEvent.click(button);
    const root = canvasElement.querySelector<HTMLElement>(".kb-codeblock");
    if (!root) throw new Error("Missing code block");
    const width = root.style.inlineSize;
    for (const size of [160, 288]) {
      root.style.inlineSize = `${size}px`;
      const bounds = root.getBoundingClientRect();
      for (const action of root.querySelectorAll("button")) {
        const actionBounds = action.getBoundingClientRect();
        expect(actionBounds.right).toBeLessThanOrEqual(bounds.right + 1);
        expect(actionBounds.left).toBeGreaterThanOrEqual(bounds.left - 1);
      }
      const [toggleAction, copyAction] = root.querySelectorAll("button");
      if (toggleAction && copyAction) {
        expect(
          Math.abs(
            toggleAction.getBoundingClientRect().top - copyAction.getBoundingClientRect().top,
          ),
        ).toBeLessThanOrEqual(1);
      }
    }
    root.style.inlineSize = width;
  },
};
export const LongCommand: Story = {
  args: {
    title: "One command, exact arguments",
    children:
      'curl --request POST "https://api.example.com/v1/workspaces/production/events?include=deployment,environment,commit" --header "Content-Type: application/json"',
    maxHeight: "12rem",
  },
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>(".kb-codeblock");
    if (!root) throw new Error("Missing code block");
    const width = root.style.inlineSize;
    for (const size of [160, 288]) {
      root.style.inlineSize = `${size}px`;
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
      const viewport = within(root).getByRole("region");
      viewport.focus();
      await expect(viewport).toHaveFocus();
      viewport.scrollLeft = 80;
      expect(viewport.scrollLeft).toBeGreaterThan(0);
    }
    root.style.inlineSize = width;
  },
};
export const ReadOnly: Story = { args: { copyable: false } };
export const Disabled: Story = { args: { disabled: true } };
export const CopyFeedback: Story = {
  args: { feedbackDuration: 0 },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    let copied = "";
    try {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (value: string) => {
            copied = value;
          },
        },
      });
      const button = canvas.getByRole("button", { name: "Copy code" });
      button.focus();
      await userEvent.keyboard(" ");
      await expect(button).toHaveTextContent("Copied");
      expect(copied).toBe(args.children);
      await expect(canvas.getByRole("status")).toHaveTextContent("Code copied to clipboard");
      await expect(button).toHaveFocus();
    } finally {
      if (original) Object.defineProperty(navigator, "clipboard", original);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  },
};

export const CopyFailure: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    try {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async () => {
            throw new Error("Permission denied");
          },
        },
      });
      await userEvent.click(canvas.getByRole("button", { name: "Copy code" }));
      await expect(canvas.getByRole("button", { name: "Copy failed" })).toBeEnabled();
      await expect(canvas.getByRole("status")).toBeVisible();
      await expect(canvas.getByRole("status")).toHaveTextContent(
        "Select and copy the text manually.",
      );
      await expect(canvas.getByRole("region", { name: "Terminal" })).toHaveTextContent(
        "bun add @kb.ui/react",
      );
    } finally {
      if (original) Object.defineProperty(navigator, "clipboard", original);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  },
};

export const Localized: Story = {
  args: {
    title: "Installation",
    copyLabel: "In Zwischenablage kopieren",
    copyingLabel: "Wird kopiert…",
    copiedLabel: "Kopiert",
    copyErrorLabel: "Erneut kopieren",
    successMessage: "Befehl kopiert",
    errorMessage: "Kopieren fehlgeschlagen. Text markieren und manuell kopieren.",
  },
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>(".kb-codeblock");
    if (!root) throw new Error("Missing code block");
    const width = root.style.inlineSize;
    root.style.inlineSize = "160px";
    const button = within(root).getByRole("button", { name: "In Zwischenablage kopieren" });
    const bounds = root.getBoundingClientRect();
    expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(bounds.right + 1);
    expect(button.getBoundingClientRect().left).toBeGreaterThanOrEqual(bounds.left - 1);
    root.style.inlineSize = width;
  },
};

export const Colorful: Story = {
  render: () => (
    <CodeBlock
      title="src/Reference.tsx"
      language="tsx"
      lineNumbers
      style={
        {
          "--kb-code-syntax-keyword": "var(--kb-color-accent-ink)",
          "--kb-code-syntax-string": "var(--kb-color-success)",
          "--kb-code-syntax-tag": "var(--kb-color-info)",
          "--kb-code-syntax-function": "var(--kb-color-info)",
          "--kb-code-syntax-attribute": "var(--kb-color-warning)",
        } as CSSProperties
      }
    >
      {`import { CopyableText } from "@kb.ui/react";

export function Reference() {
  return <CopyableText tone="accent" value="release/2026.10" />;
}`}
    </CodeBlock>
  ),
};
