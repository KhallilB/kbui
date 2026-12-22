import { clsx } from "clsx";
import {
  type ComponentProps,
  type CSSProperties,
  Fragment,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { type ClassNames, kb } from "../../utils/kb";
import { type CopyFeedbackProps, useClipboard } from "../../utils/useClipboard";
import { Heading } from "../Heading/Heading";
import { languageForFile, parseFileExcerpt } from "./fileSource";
import {
  analyzeDiff,
  analyzeMarkdown,
  type CodeLanguage,
  type CodeToken,
  type DiffLanguage,
  formatCodeLanguage,
  tokenizeCode,
} from "./tokenize";

export {
  type CodeLanguage,
  type CodeSyntaxKind,
  type CodeToken,
  type DiffLanguage,
  tokenizeCode,
} from "./tokenize";

export type CodePart =
  | "header"
  | "meta"
  | "title"
  | "language"
  | "actions"
  | "toggle"
  | "copy"
  | "actionLabel"
  | "feedback"
  | "viewport"
  | "pre"
  | "content"
  | "line"
  | "lineNumber"
  | "lineText"
  | "lineSign";

export type CodeActionDisplay = "icon" | "labeled";

export type CodeProps = Omit<ComponentProps<"code">, "ref" | "title" | "onCopy"> &
  CopyFeedbackProps & {
    ref?: Ref<HTMLElement> | undefined;
    block?: boolean | undefined;
    language?: CodeLanguage | undefined;
    /** Grammar of the changed source; selects `language="diff"` when `language` is unset. */
    diffLanguage?: DiffLanguage | undefined;
    title?: string | undefined;
    copyable?: boolean | undefined;
    actionDisplay?: CodeActionDisplay | undefined;
    lineNumbers?: boolean | undefined;
    startLine?: number | undefined;
    highlightLines?: readonly number[] | undefined;
    minLines?: number | undefined;
    collapsible?: boolean | undefined;
    collapsedLines?: number | undefined;
    defaultCollapsed?: boolean | undefined;
    collapsed?: boolean | undefined;
    onCollapsedChange?: ((collapsed: boolean) => void) | undefined;
    maxHeight?: string | number | undefined;
    tokens?: readonly CodeToken[] | undefined;
    classNames?: ClassNames<CodePart> | undefined;
  };

function renderLineTokens(
  lineText: string,
  lineStart: number,
  tokens: readonly CodeToken[],
  inlineMarkdown: boolean,
): ReactNode {
  if (!lineText || tokens.length === 0) return lineText;
  const lineEnd = lineStart + lineText.length;
  const nodes: ReactNode[] = [];
  let cursor = 0;

  for (const [tokStart, tokEnd, kind] of tokens) {
    if (tokEnd <= lineStart) continue;
    if (tokStart >= lineEnd) break;
    const start = Math.max(tokStart, lineStart) - lineStart;
    const end = Math.min(tokEnd, lineEnd) - lineStart;
    if (start > cursor) {
      nodes.push(lineText.slice(cursor, start));
    }
    if (end > start) {
      const text = lineText.slice(start, end);
      nodes.push(
        inlineMarkdown && kind === "string" ? (
          <code key={start} {...kb("code")}>
            {text.slice(1, -1)}
          </code>
        ) : (
          <span key={start} data-syntax={kind}>
            {text}
          </span>
        ),
      );
      cursor = end;
    }
  }

  if (cursor === 0) return lineText;
  if (cursor < lineText.length) {
    nodes.push(lineText.slice(cursor));
  }
  return nodes;
}

export function Code({
  ref,
  block,
  language,
  diffLanguage,
  title,
  copyable,
  actionDisplay = "icon",
  onCopy,
  onCopyError,
  disabled = false,
  feedbackDuration,
  copyLabel = "Copy code",
  copyingLabel = "Copying…",
  copiedLabel = "Copied",
  copyErrorLabel = "Copy failed",
  successMessage = "Code copied to clipboard",
  errorMessage = "Failed to copy code. Select and copy the text manually.",
  lineNumbers: lineNumbersProp,
  startLine = 1,
  highlightLines,
  minLines,
  collapsible = false,
  collapsedLines,
  defaultCollapsed = false,
  collapsed: collapsedProp,
  onCollapsedChange,
  maxHeight,
  tokens,
  classNames,
  className,
  style,
  children,
  ...props
}: CodeProps) {
  const viewportId = useId();
  const [uncontrolledCollapsed, setUncontrolledCollapsed] = useState(defaultCollapsed);
  const rawCode = typeof children === "string" ? children : "";
  const clipboard = useClipboard(rawCode, { disabled, feedbackDuration, onCopy, onCopyError });
  const copyState = clipboard.state;
  const [expandedHeight, setExpandedHeight] = useState<number | undefined>(undefined);
  const preRef = useRef<HTMLElement | null>(null);

  const resolvedMinLines =
    minLines !== undefined && minLines > 0 ? Math.floor(minLines) : undefined;
  const resolvedCollapsedLines =
    collapsedLines !== undefined && collapsedLines > 0
      ? Math.floor(collapsedLines)
      : collapsible && resolvedMinLines !== undefined
        ? resolvedMinLines
        : undefined;

  const hasBlockProps =
    language !== undefined ||
    diffLanguage !== undefined ||
    title !== undefined ||
    copyable !== undefined ||
    lineNumbersProp ||
    (highlightLines !== undefined && highlightLines.length > 0) ||
    resolvedMinLines !== undefined ||
    collapsible ||
    resolvedCollapsedLines !== undefined ||
    maxHeight !== undefined ||
    tokens !== undefined;
  const isMultilineString = typeof children === "string" && children.includes("\n");
  const isBlock = block ?? (hasBlockProps || isMultilineString);
  const sourceLines = isBlock && typeof children === "string" ? rawCode.split("\n") : [];
  const excerpt = tokens === undefined ? parseFileExcerpt(sourceLines) : undefined;
  const inferredLanguage =
    tokens === undefined && typeof children === "string"
      ? (excerpt?.language ?? languageForFile(title))
      : undefined;
  const displayLanguage = language ?? (diffLanguage ? "diff" : inferredLanguage);
  const isDocument =
    excerpt !== undefined && (displayLanguage === "md" || displayLanguage === "markdown");
  const Frame = isDocument ? "div" : "pre";

  // biome-ignore lint/correctness/useExhaustiveDependencies: Re-measure on frame or line count changes.
  useEffect(() => {
    if (!collapsible || !isBlock) return;
    const element = preRef.current;
    if (!element) return;
    const measure = () => {
      const next = Math.ceil(element.getBoundingClientRect().height) || element.scrollHeight;
      if (next > 0) setExpandedHeight(next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [collapsible, Frame, isBlock, resolvedMinLines]);

  if (!isBlock) {
    return (
      <code
        {...props}
        ref={ref as Ref<HTMLElement>}
        title={title}
        style={style}
        data-kb-surface="recessed"
        {...kb("code", {}, className)}
      >
        {children}
      </code>
    );
  }

  const isCollapsed = collapsible ? (collapsedProp ?? uncontrolledCollapsed) : false;
  const showCopy = copyable ?? true;
  const displayTitle = title ?? excerpt?.title;
  const languageLabel = formatCodeLanguage(displayLanguage);
  const lineNumbers = lineNumbersProp ?? Boolean(excerpt);
  const hasMeta = Boolean(displayTitle || languageLabel);
  const hasActions = Boolean(collapsible || showCopy);
  const showHeader = hasMeta || hasActions;

  const lines = excerpt?.lines ?? sourceLines;
  const Content = isDocument ? "div" : "code";
  const Line = isDocument ? "div" : "span";
  const markdown = isDocument ? analyzeMarkdown(lines) : undefined;
  const diff =
    displayLanguage === "diff" && typeof children === "string"
      ? analyzeDiff(lines, { language: diffLanguage, inferred: inferredLanguage })
      : undefined;
  const resolvedTokens =
    typeof children === "string"
      ? (tokens ??
        markdown?.tokens ??
        diff?.tokens ??
        tokenizeCode(excerpt ? lines.join("\n") : rawCode, displayLanguage))
      : [];
  const highlightSet =
    highlightLines && highlightLines.length > 0 ? new Set(highlightLines) : undefined;
  const extraLineCount =
    typeof children === "string" &&
    resolvedMinLines !== undefined &&
    resolvedMinLines > lines.length
      ? resolvedMinLines - lines.length
      : 0;

  const hasCustomVars =
    (excerpt !== undefined && lineNumbers) ||
    maxHeight !== undefined ||
    resolvedMinLines !== undefined ||
    resolvedCollapsedLines !== undefined ||
    (collapsible && expandedHeight !== undefined);
  const blockStyle: CSSProperties | undefined = hasCustomVars
    ? ({
        ...style,
        ...(excerpt && lineNumbers
          ? { "--_code-gutter-digits": String(excerpt.numbers.at(-1)).length }
          : null),
        ...(maxHeight !== undefined
          ? { "--_code-max-height": typeof maxHeight === "number" ? `${maxHeight}px` : maxHeight }
          : null),
        ...(resolvedMinLines !== undefined
          ? { "--_code-min-lines": String(resolvedMinLines) }
          : null),
        ...(resolvedCollapsedLines !== undefined
          ? { "--_code-collapsed-lines": String(resolvedCollapsedLines) }
          : null),
        ...(collapsible && expandedHeight !== undefined
          ? { "--_code-expanded-max-height": `${expandedHeight}px` }
          : null),
      } as CSSProperties)
    : style;

  const handleToggleCollapse = () => {
    const next = !isCollapsed;
    if (collapsedProp === undefined) {
      setUncontrolledCollapsed(next);
    }
    onCollapsedChange?.(next);
  };

  const resolvedCopyLabel = {
    idle: copyLabel,
    pending: copyingLabel,
    copied: copiedLabel,
    failed: copyErrorLabel,
  }[copyState];
  const toggleLabel = isCollapsed ? "Expand code" : "Collapse code";
  const isIconOnly = actionDisplay === "icon";
  const copyAnnouncement =
    copyState === "copied"
      ? successMessage
      : copyState === "failed"
        ? errorMessage
        : copyState === "pending"
          ? copyingLabel
          : "";

  let offset = 0;

  return (
    <div
      {...(props as ComponentProps<"div">)}
      ref={ref as Ref<HTMLDivElement>}
      style={blockStyle}
      data-kb-surface="recessed"
      {...kb(
        "code",
        {
          block: true,
          "action-display": actionDisplay,
          "line-numbers": lineNumbers || undefined,
          "min-lines": resolvedMinLines !== undefined || undefined,
          collapsible: collapsible || undefined,
          collapsed: isCollapsed || undefined,
          "collapsed-lines": resolvedCollapsedLines !== undefined || undefined,
          language: displayLanguage || undefined,
          excerpt: excerpt ? true : undefined,
          document: isDocument || undefined,
        },
        className,
      )}
    >
      {showHeader ? (
        <div className={clsx("kb-code-header", classNames?.header)}>
          {hasMeta ? (
            <div className={clsx("kb-code-meta", classNames?.meta)}>
              {displayTitle ? (
                <span className={clsx("kb-code-title", classNames?.title)}>{displayTitle}</span>
              ) : null}
              {languageLabel ? (
                <span className={clsx("kb-code-language", classNames?.language)}>
                  {languageLabel}
                </span>
              ) : null}
            </div>
          ) : null}
          {hasActions ? (
            <div className={clsx("kb-code-actions", classNames?.actions)}>
              {collapsible ? (
                <button
                  type="button"
                  className={clsx("kb-code-toggle", classNames?.toggle)}
                  aria-expanded={!isCollapsed}
                  aria-controls={viewportId}
                  title={isIconOnly ? toggleLabel : undefined}
                  onClick={handleToggleCollapse}
                >
                  <svg aria-hidden="true" viewBox="0 0 16 16">
                    <path d="M4.5 6.25 8 9.75l3.5-3.5" />
                  </svg>
                  <span
                    className={clsx(
                      "kb-code-action-label",
                      isIconOnly && "kb-sr-only",
                      classNames?.actionLabel,
                    )}
                  >
                    {toggleLabel}
                  </span>
                </button>
              ) : null}
              {showCopy ? (
                <button
                  type="button"
                  className={clsx("kb-code-copy", classNames?.copy)}
                  data-copy-state={copyState}
                  disabled={clipboard.disabled}
                  aria-disabled={copyState === "pending" || undefined}
                  title={isIconOnly ? resolvedCopyLabel : undefined}
                  onClick={() => void clipboard.copy()}
                >
                  {copyState === "copied" ? (
                    <svg aria-hidden="true" viewBox="0 0 16 16">
                      <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                    </svg>
                  ) : copyState === "failed" ? (
                    <svg aria-hidden="true" viewBox="0 0 16 16">
                      <path d="M8 4.5v4.5M8 11.75h.01" />
                    </svg>
                  ) : (
                    <svg aria-hidden="true" viewBox="0 0 16 16">
                      <rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5" />
                      <path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
                    </svg>
                  )}
                  <span
                    className={clsx(
                      "kb-code-action-label",
                      isIconOnly && "kb-sr-only",
                      classNames?.actionLabel,
                    )}
                  >
                    {resolvedCopyLabel}
                  </span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {showCopy ? (
        <span
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={clsx(
            "kb-code-feedback",
            copyState !== "failed" && "kb-sr-only",
            classNames?.feedback,
          )}
        >
          {copyAnnouncement}
        </span>
      ) : null}
      <section
        id={viewportId}
        aria-label={displayTitle || "Code"}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Scrollable source needs keyboard access.
        tabIndex={0}
        className={clsx("kb-code-viewport", classNames?.viewport)}
      >
        <Frame
          ref={(element: HTMLElement | null) => {
            preRef.current = element;
          }}
          className={clsx("kb-code-pre", classNames?.pre)}
        >
          <Content className={clsx("kb-code-content", classNames?.content)}>
            {typeof children === "string" ? (
              <>
                {lines.map((lineText, idx) => {
                  const lineStart = offset;
                  offset += lineText.length + 1;
                  const lineNumber = excerpt ? excerpt.numbers[idx] : startLine + idx;
                  const isHighlighted = lineNumber !== undefined && highlightSet?.has(lineNumber);
                  const row = markdown?.rows.get(idx);
                  const change = diff?.rows.get(idx);
                  const contentStart = change ? 1 : row?.kind === "heading" ? row.contentStart : 0;
                  const Row = change === "added" ? "ins" : change === "removed" ? "del" : Line;
                  const content = renderLineTokens(
                    lineText.slice(contentStart),
                    lineStart + contentStart,
                    resolvedTokens,
                    isDocument,
                  );
                  return (
                    <Fragment key={lineNumber ?? "trailing-newline"}>
                      {idx > 0 ? "\n" : null}
                      <Row
                        className={clsx("kb-code-line", classNames?.line)}
                        data-diff={change}
                        data-highlighted={isHighlighted ? "" : undefined}
                      >
                        {lineNumbers ? (
                          <span
                            className={clsx("kb-code-line-number", classNames?.lineNumber)}
                            data-line-number={lineNumber}
                            aria-hidden="true"
                          />
                        ) : null}
                        <Line
                          className={clsx("kb-code-line-text", classNames?.lineText)}
                          data-document-line={row?.kind}
                        >
                          {change ? (
                            <span className={clsx("kb-code-line-sign", classNames?.lineSign)}>
                              {lineText[0]}
                            </span>
                          ) : null}
                          {row?.kind === "heading" ? (
                            <Heading level={row.level} size={row.level === 1 ? "md" : "sm"}>
                              {content}
                            </Heading>
                          ) : (
                            content
                          )}
                        </Line>
                      </Row>
                    </Fragment>
                  );
                })}
                {extraLineCount > 0
                  ? Array.from({ length: extraLineCount }, (_, extraOffset) => {
                      const lineNumber = startLine + lines.length + extraOffset;
                      const isHighlighted = !excerpt && highlightSet?.has(lineNumber);
                      return (
                        <span
                          key={`pad-${lineNumber}`}
                          className={clsx("kb-code-line", classNames?.line)}
                          data-highlighted={isHighlighted ? "" : undefined}
                          aria-hidden="true"
                        >
                          {lineNumbers ? (
                            <span
                              className={clsx("kb-code-line-number", classNames?.lineNumber)}
                              data-line-number={excerpt ? undefined : lineNumber}
                              aria-hidden="true"
                            />
                          ) : null}
                          <span className={clsx("kb-code-line-text", classNames?.lineText)} />
                        </span>
                      );
                    })
                  : null}
              </>
            ) : (
              children
            )}
          </Content>
        </Frame>
      </section>
    </div>
  );
}
