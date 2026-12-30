import { coveragePositions, type Revision } from "@kb.ui/chat-core";
import * as React from "react";

export type CoverageRulerTone = "current" | "behind" | "failed";
export interface CoverageRulerProps<R extends Revision = Revision>
  extends Omit<React.ComponentPropsWithoutRef<"div">, "children"> {
  readonly revisions: readonly R[];
  readonly coveredRevision: R | null;
  readonly currentRevision: R | null;
  readonly tone?: CoverageRulerTone | undefined;
  readonly labels?: boolean | undefined;
  readonly nowWord?: string | undefined;
  readonly checkedWord?: string | undefined;
}

const rightOf = (el: HTMLElement) => {
  const small = el.querySelector("small");
  return Math.max(el.getBoundingClientRect().right, small?.getBoundingClientRect().right ?? 0);
};

export function CoverageRuler<R extends Revision = Revision>({
  revisions,
  coveredRevision,
  currentRevision,
  tone,
  labels = true,
  nowWord = "now",
  checkedWord = "checked",
  className,
  style,
  ...props
}: CoverageRulerProps<R>) {
  const pos = coveragePositions(revisions, coveredRevision, currentRevision);
  const coveredRef = React.useRef<HTMLSpanElement>(null);
  const currentRef = React.useRef<HTMLSpanElement>(null);
  const [hideCovered, setHideCovered] = React.useState(false);
  const compact = (pos?.points.length ?? 0) > 4;
  const distinct =
    pos !== null && pos.coveredIndex !== null && pos.coveredIndex !== pos.currentIndex;
  const tooClose = compact && distinct && Math.abs(pos.current - pos.covered) < 0.22;
  const measureKey =
    labels && compact && distinct && !tooClose
      ? `${pos.covered}:${pos.current}:${String(coveredRevision)}:${String(currentRevision)}:${checkedWord}:${nowWord}`
      : null;
  React.useLayoutEffect(() => {
    if (measureKey === null) return setHideCovered(false);
    const measure = () => {
      const [a, b] = [coveredRef.current, currentRef.current];
      if (!a || !b) return;
      const [ar, br] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
      if (ar.width && br.width)
        setHideCovered(rightOf(a) + 4 > br.left && rightOf(b) + 4 > ar.left);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    if (coveredRef.current?.parentElement) ro.observe(coveredRef.current.parentElement);
    return () => ro.disconnect();
  }, [measureKey]);
  if (!pos) return null;
  const shown = labels
    ? pos.points.filter(
        (_, i) =>
          !compact || i === pos.currentIndex || (distinct && !tooClose && i === pos.coveredIndex),
      )
    : [];
  const rootProps = {
    ...props,
    className: className ? `kb-chat-ruler ${className}` : "kb-chat-ruler",
    "data-tone": tone ?? (pos.coveredIndex === pos.currentIndex ? "current" : "behind"),
    "data-labels": labels ? "true" : "false",
    style: {
      ...style,
      "--kb-chat-covered": pos.covered,
      "--kb-chat-current": pos.current,
    } as React.CSSProperties,
  };
  return (
    <div {...rootProps} aria-hidden="true">
      <div className="kb-chat-ruler-track">
        <span className="kb-chat-ruler-gap" />
        <span className="kb-chat-ruler-bar" />
        <span className="kb-chat-ruler-index" />
      </div>
      {shown.map((pt) => {
        const isNow = pt.revision === pos.currentRevision;
        const isChecked = distinct && pt.revision === pos.coveredRevision;
        return (
          <span
            key={String(pt.revision)}
            ref={isNow ? currentRef : isChecked ? coveredRef : undefined}
            className="kb-chat-ruler-label"
            data-now={isNow ? "true" : "false"}
            data-checked={isChecked ? "true" : "false"}
            data-hidden={isChecked && hideCovered ? "true" : undefined}
            style={{ "--kb-chat-at": pt.position } as React.CSSProperties}
          >
            <span className="kb-chat-id">{String(pt.revision)}</span>
            {isChecked && <small data-word="checked">{checkedWord}</small>}
            {isNow && <small data-word="now">{nowWord}</small>}
          </span>
        );
      })}
    </div>
  );
}
