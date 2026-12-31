import * as React from "react";

export type ChangeLineSign = "+" | "-" | " ";

export interface ChangeLine {
  readonly sign: ChangeLineSign;
  readonly text: string;
}

export interface ChangeProps extends Omit<React.ComponentPropsWithoutRef<"div">, "children"> {
  readonly lines: readonly ChangeLine[];
  readonly label?: string | undefined;
  readonly showAllLabel?: ((total: number) => string) | undefined;
  readonly showFirstLabel?: ((count: number) => string) | undefined;
}

const SIGNS: Record<ChangeLineSign, "added" | "removed" | "same"> = {
  "+": "added",
  "-": "removed",
  " ": "same",
};
const FOLD_OVER = 16;
const FOLD_TO = 12;

export function Change({
  lines,
  label = "Proposed change",
  showAllLabel = (total) => `Show all ${total} lines`,
  showFirstLabel = (count) => `Show first ${count} lines`,
  className,
  ...props
}: ChangeProps) {
  const [open, setOpen] = React.useState(false);
  const long = lines.length > FOLD_OVER;
  const isOpen = long && open;
  const visible = long && !open ? lines.slice(0, FOLD_TO) : lines;

  return (
    <div
      {...props}
      className={className ? `kb-chat-change ${className}` : "kb-chat-change"}
      data-open={isOpen}
    >
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: long diff lines scroll in this region so keyboard users need focus access. */}
      <section className="kb-chat-diff" aria-label={label} tabIndex={0}>
        <div>
          {visible.map(({ sign, text }, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: diff lines are positional and may contain duplicate text.
            <div key={i} className="kb-chat-line" data-line={SIGNS[sign]}>
              <span aria-hidden="true">{sign === "-" ? "−" : sign}</span>
              {sign !== " " && <span className="kb-chat-sr">{SIGNS[sign]}: </span>}
              <code>{text}</code>
            </div>
          ))}
        </div>
      </section>
      {long && (
        <button
          type="button"
          className="kb-chat-more"
          aria-expanded={isOpen}
          onClick={() => setOpen((v) => !v)}
        >
          {isOpen ? showFirstLabel(FOLD_TO) : showAllLabel(lines.length)}
        </button>
      )}
    </div>
  );
}
