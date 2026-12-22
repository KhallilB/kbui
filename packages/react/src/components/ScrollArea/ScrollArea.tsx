import { ScrollArea as Base } from "@base-ui/react/scroll-area";
import { clsx } from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { type ClassNames, kb } from "../../utils/kb";
import { useStickToBottom } from "./useStickToBottom";

/** Scrolling region that keyboard users can reach: the viewport is a named, focusable region. */
export type ScrollAreaProps = Omit<Base.Root.Props, "className" | "children"> & {
  /** Plain class string; Base UI's function form is not supported. */
  className?: string;
  /** Accessible name of the region. */
  label: string;
  /** Height cap, any CSS length; content scrolls past it. */
  maxHeight?: string;
  /** Keeps the newest content in view until the reader scrolls up. */
  stickToBottom?: boolean | undefined;
  /** Called when following stops (`false`) or resumes (`true`). */
  onStickChange?: ((stuck: boolean) => void) | undefined;
  /** Scrolled content. */
  children: ReactNode;
  /** Classes for inner parts, keyed by part. */
  classNames?: ClassNames<"viewport" | "scrollbar" | "thumb">;
};

export function ScrollArea({
  classNames,
  label,
  maxHeight,
  className,
  style,
  children,
  stickToBottom = false,
  onStickChange,
  ...props
}: ScrollAreaProps) {
  const { viewportRef, contentRef } = useStickToBottom(stickToBottom, onStickChange);
  const vars = maxHeight ? ({ "--_scrollarea-max-height": maxHeight } as CSSProperties) : {};
  return (
    <Base.Root
      {...props}
      style={{ ...vars, ...(typeof style === "object" ? style : {}) }}
      {...kb("scrollarea", {}, className)}
    >
      <Base.Viewport
        ref={viewportRef}
        className={clsx("kb-scrollarea-viewport", classNames?.viewport)}
        tabIndex={0}
        role="region"
        aria-label={label}
      >
        <Base.Content ref={contentRef}>{children}</Base.Content>
      </Base.Viewport>
      <Base.Scrollbar
        className={clsx("kb-scrollarea-scrollbar", classNames?.scrollbar)}
        orientation="vertical"
      >
        <Base.Thumb className={clsx("kb-scrollarea-thumb", classNames?.thumb)} />
      </Base.Scrollbar>
    </Base.Root>
  );
}
