import { clsx } from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { type ClassNames, hasSlot, kb } from "../../utils/kb";
import { Link } from "../Link/Link";

export type StepperState = "complete" | "current" | "upcoming";

export type StepperStep = {
  /** Unique step id, matched against `current`. */
  id: string;
  /** Visible step name. */
  label: ReactNode;
  /** Destination; a step without one is plain text. */
  href?: string | undefined;
  /** Decorative content that replaces the default check mark or step number. */
  indicator?: ReactNode | undefined;
};

export type StepperProps = Omit<
  ComponentProps<"nav">,
  "aria-label" | "aria-labelledby" | "children" | "dangerouslySetInnerHTML"
> & {
  /** Accessible name of the navigation landmark. */
  label: string;
  /** Steps in workflow order. */
  steps: readonly StepperStep[];
  /** Id of the current step; an unknown id selects the first step. */
  current: string;
  /** Hidden text that announces each state, for translation. */
  stateLabels?: Partial<Record<StepperState, string>> | undefined;
  /** Extra class on inner parts. */
  classNames?:
    | ClassNames<"root" | "list" | "item" | "step" | "indicator" | "number" | "tick" | "label">
    | undefined;
};

const defaultStateLabels: Record<StepperState, string> = {
  complete: "Completed",
  current: "Current step",
  upcoming: "Not started",
};

export function Stepper({
  label,
  steps,
  current,
  stateLabels,
  classNames,
  className,
  ...props
}: StepperProps) {
  if (steps.length === 0) return null;
  // Position, not id, picks the current step, so repeated ids cannot produce two.
  const currentIndex = Math.max(
    steps.findIndex((step) => step.id === current),
    0,
  );
  const stepClass = clsx("kb-stepper-step", classNames?.step);
  return (
    <nav {...props} {...kb("stepper", {}, clsx(classNames?.root, className))} aria-label={label}>
      <ol className={clsx("kb-stepper-list", classNames?.list)}>
        {steps.map(({ id, label: name, href, indicator }, index) => {
          const state: StepperState =
            index < currentIndex ? "complete" : index > currentIndex ? "upcoming" : "current";
          const ariaCurrent = state === "current" ? "step" : undefined;
          const content = (
            <>
              <span
                aria-hidden="true"
                className={clsx("kb-stepper-indicator", classNames?.indicator)}
              >
                {hasSlot(indicator) ? (
                  indicator
                ) : (
                  <>
                    <span className={clsx("kb-stepper-number", classNames?.number)}>
                      {index + 1}
                    </span>
                    <svg
                      aria-hidden="true"
                      className={clsx("kb-stepper-tick", classNames?.tick)}
                      viewBox="0 0 16 16"
                    >
                      <path pathLength="1" d="m3 8 3 3 7-7" />
                    </svg>
                  </>
                )}
              </span>
              <span className={clsx("kb-stepper-label", classNames?.label)}>{name}</span>{" "}
              <span className="kb-sr-only">
                {stateLabels?.[state] ?? defaultStateLabels[state]}
              </span>
            </>
          );
          return (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: Repeated ids occupy distinct stateless positions.
              key={`${id}-${index}`}
              className={clsx("kb-stepper-item", classNames?.item)}
              data-state={state}
            >
              {href === undefined ? (
                <span className={stepClass} aria-current={ariaCurrent}>
                  {content}
                </span>
              ) : (
                <Link className={stepClass} href={href} aria-current={ariaCurrent}>
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
