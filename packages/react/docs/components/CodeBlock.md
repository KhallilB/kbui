# CodeBlock

An explicit block listing for commands, configuration and source. Reuses `Code` highlighting, line numbers, line emphasis and collapse behavior, with shared copy feedback and a keyboard-scrollable viewport.

[All components](../../README.md#components) · [Usage](#usage) · [Reference](#reference) · [Live examples and accessibility](https://kbui.kcb.pro/storybook/?path=/docs/components-codeblock--docs)

## Usage

```tsx
import "@kb.ui/react/styles.css";
import { CodeBlock } from "@kb.ui/react";

export function Example() {
  return (
    <CodeBlock title="Terminal" language="bash" copyLabel="Copy install command">
      {"bun add @kb.ui/react"}
    </CodeBlock>
  );
}
```

`children` must be the exact source string. Copy writes that string even when the block is collapsed. Empty strings disable copying. `CodeBlock` always renders a block, including single-line commands. It uses `.kb-codeblock.kb-code[data-block]` and shares `.kb-code-*` parts and `--kb-code-*` tokens with `Code`.

Use a filename or path as `title` to infer the language from its extension. Supported extensions cover Markdown, TypeScript, JavaScript, CSS, HTML, JSON, shell scripts, and `.diff` or `.patch` files. Other file extensions use plain text. Set `language` to choose the grammar yourself.

An excerpt can start with a file path followed by increasing source line numbers, with each line in the form `28| Design principles`. The path appears in the header unless you supply a title. The original numbers appear in the gutter and work with `highlightLines`.

Markdown excerpts use kbui headings for lines marked with `#` and inline `Code` styling for backticked text. Fenced lines remain literal. Expanded Markdown wraps, and the copy button writes the entire input, including the path, line prefixes and Markdown markers. To show raw Markdown source, pass the source without the excerpt's path and line prefixes. Supplying `tokens` also keeps the listing literal and skips automatic detection.

Clipboard feedback appears after the actual write resolves. Pending writes suppress repeat activation and preserve button focus. Errors stay visible with manual selection instructions until retry or source change. Success resets after `feedbackDuration` (two seconds by default, zero retains it). Changes to source or disabled state invalidate outstanding feedback; unmounted instances ignore completion. Already-issued operating-system writes cannot be cancelled.

The named viewport has a keyboard focus stop for horizontal and vertical scrolling. `title` names that region, falling back to `Code`. Syntax color and line emphasis supplement source text; explain important lines in surrounding prose. The collapse action exposes its expanded state and controlled viewport without moving focus. Use controlled `collapsed` with `onCollapsedChange`, or `defaultCollapsed` for local state.

Override `--kb-code-syntax-*` through `style` or a class to change individual syntax colors. The Colorful example maps keyword, string, tag, function and attribute colors to semantic theme tokens. All code and clipboard contents remain unchanged; verify contrast against the listing background after customization.

## Diffs

Set `language="diff"` to show a unified diff in one column. Lines starting with `+` or `-` get a tint, an edge mark and a bold sign, so a change never depends on color alone.

```tsx
import { CodeBlock } from "@kb.ui/react";

export function RetryChange() {
  return (
    <CodeBlock title="src/retry.ts" language="diff" lineNumbers highlightLines={[2]}>
      {" export const retry = {\n-  attempts: 1,\n+  attempts: 3,\n };"}
    </CodeBlock>
  );
}
```

Pass a full `git diff` or only the changed lines. In a full diff, file headers and `@@` hunk lines stay unmarked, including when a removed line itself starts with `--`. The code inside each file uses the grammar for the filename in its header. Short snippets use the filename in `title`. Commit messages and statistics from `git show`, `git log` and `git format-patch` stay unmarked, and so do default patch signatures. Set `diffLanguage` to choose the grammar yourself.

Changed lines render as native `ins` and `del` elements. The signs are part of the text, so selecting or copying returns the exact source. `lineNumbers` counts the displayed diff lines, not the lines of the old or new file, and `highlightLines` uses those numbers.

Customize rows with `--kb-code-diff-added-background`, `--kb-code-diff-added-border`, `--kb-code-diff-removed-background` and `--kb-code-diff-removed-border`. Forced colors drop the tints and use a solid edge for added lines and a dashed edge for removed lines. Keep `--kb-code-line-padding-inline` at 3px or more so changed and unchanged text stays aligned. Side-by-side views, combined merge diffs (`@@@`) and word-level changes are not supported.

## More examples

- [Colorful](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--colorful): customize individual syntax roles with theme colors.
- [Source](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--source): highlighted TSX with line numbers and emphasis.
- [Configuration](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--configuration): JSON payload.
- [Document excerpt](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--document-excerpt): inferred Markdown with source line numbers and wrapping.
- [Diff](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--diff): a two-file `git diff` with line numbers and an emphasized change.
- [Collapsible](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--collapsible): bounded long listings with full-source copy.
- [Long command](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--long-command): keyboard scrolling without page overflow.
- [Copy feedback](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--copy-feedback): exact clipboard text and retained focus.
- [Copy failure](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--copy-failure): visible recovery instructions and retained source.
- [Localized](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--localized): long translated labels wrap within narrow listings.
- [Read only](https://kbui.kcb.pro/storybook/?path=/story/components-codeblock--read-only): source without a copy control.

## Reference

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `children` | `string` | required | Exact source, including whitespace and trailing newlines |
| `title` | `string` | unset | Header text and accessible viewport name |
| `language` | `CodeLanguage` | inferred for filenames | `tsx`, `ts`, `jsx`, `js`, `css`, `html`, `json`, `bash`, `markdown`, `diff` and aliases. `plain` disables syntax coloring. |
| `diffLanguage` | `DiffLanguage` | inferred from file headers, then `title` | Grammar of the source inside a diff; see [Diffs](#diffs) |
| `copyable` | `boolean` | `true` | Show copy action and status region |
| `disabled` | `boolean` | `false` | Disable copy while retaining source and collapse interaction |
| `copyLabel`, `copyingLabel`, `copiedLabel`, `copyErrorLabel` | `string` | `"Copy code"`, `"Copying…"`, `"Copied"`, `"Copy failed"` | Visible button names; failed action retries |
| `successMessage` | `string` | `"Code copied to clipboard"` | Polite success announcement |
| `errorMessage` | `string` | `"Failed to copy code. Select and copy the text manually."` | Visible polite recovery instructions |
| `feedbackDuration` | `number` | `2000` | Success reset in milliseconds; zero retains feedback, invalid or negative uses default |
| `onCopy` | `(source: string) => void` | unset | Current clipboard write succeeded; replaces native clipboard event prop |
| `onCopyError` | `(error: unknown) => void` | unset | Current write failed or API unavailable |
| `lineNumbers` | `boolean` | true for numbered excerpts | Decorative line gutter |
| `startLine` | `number` | `1` | First displayed line number |
| `highlightLines` | `readonly number[]` | unset | Emphasized display line numbers, accounting for `startLine` |
| `minLines` | `number` | unset | Minimum displayed lines without altering source |
| `collapsible` | `boolean` | `false` | Show expand/collapse action |
| `collapsedLines` | `number` | unset | Collapsed viewport line count; falls back to `minLines` |
| `defaultCollapsed` | `boolean` | `false` | Initial local collapsed state |
| `collapsed` | `boolean` | unset | Controlled collapsed state |
| `onCollapsedChange` | `(collapsed: boolean) => void` | unset | Collapse state request |
| `maxHeight` | `string \| number` | unset | Scrollable viewport limit; number interpreted as CSS pixels |
| `tokens` | `readonly CodeToken[]` | automatic | Ordered, non-overlapping UTF-16 ranges for external syntax highlighting |
| `classNames` | `Partial<Record<CodePart, string>>` | unset | Shared `Code` slots including `copy`, `feedback`, `viewport`, `line`, `lineNumber`, `lineText`, `lineSign` |
| `className`, `ref`, other props | Native root props | unset | Root `div`; ref typed as HTMLDivElement |

Supported languages use `Code`'s tokenizer. You can supply tokens from an external highlighter. When loading standalone CSS parts, import `code.css` before `codeblock.css` and include `heading.css` for Markdown excerpts. The bundled stylesheet includes all three.

Automated checks exercise exact copies, controlled collapse, keyboard activation, scrolling and accessibility scans. Verify real clipboard permission behavior and human screen-reader announcements in the consuming application. See [shared copy guidance](https://github.com/KhallilB/kbui/blob/main/docs/guides/copyable-content.md).

## Related components

Use [`Code`](Code.md) for inline literals or automatic block detection and [`CopyableText`](CopyableText.md) for identifiers and references outside source listings.
