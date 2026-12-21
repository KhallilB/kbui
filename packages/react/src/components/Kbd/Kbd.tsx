import { clsx } from "clsx";
import type { ComponentProps } from "react";
import { type ClassNames, kb } from "../../utils/kb";

export type KbdProps = Omit<ComponentProps<"kbd">, "children" | "dangerouslySetInnerHTML"> & {
  /** Key names or glyphs in display order. */
  keys: readonly string[];
  /** Spoken shortcut, especially for symbols such as ⌘. */
  label?: string | undefined;
  /** Visual key cap size. */
  size?: "sm" | "md" | undefined;
  /** Extra class on each visible key. */
  classNames?: ClassNames<"key"> | undefined;
};

export function Kbd({ keys, label, size = "md", classNames, className, ...props }: KbdProps) {
  const keyClass = clsx("kb-kbd-key", classNames?.key);
  return (
    <kbd {...props} {...kb("kbd", { size }, className)}>
      <span className="kb-sr-only">{label?.trim() || keys.join(" + ")}</span>
      {keys.map((key, index) => (
        // biome-ignore lint/a11y/noAriaHiddenOnFocusable: A plain kbd has no focus behavior.
        <kbd
          // biome-ignore lint/suspicious/noArrayIndexKey: Repeated keys occupy distinct stateless positions.
          key={index}
          aria-hidden="true"
          className={keyClass}
        >
          {key}
        </kbd>
      ))}
    </kbd>
  );
}
