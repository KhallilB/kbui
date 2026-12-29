import { Field } from "@base-ui/react/field";
import { Input as BaseInput } from "@base-ui/react/input";
import { clsx } from "clsx";
import { type ReactNode, useId } from "react";
import { joinIds } from "../../utils/joinIds";
import {
  type ClassNames,
  hasSlot,
  kb,
  resolveInvalid,
  type SurfaceState,
  surfaceStateAttr,
} from "../../utils/kb";

export type InputSize = "sm" | "md" | "lg";

export type InputProps = Omit<BaseInput.Props, "size" | "className"> & {
  /** Plain class string for the root. */
  className?: string;
  /** Visible label; required for accessibility. */
  label: string;
  /** Hide the label visually, keep it for screen readers. */
  visuallyHidden?: boolean;
  /** Helper text under the control. */
  description?: string;
  /** Error message; when set the field is invalid. */
  error?: string;
  /** Control height scale. */
  size?: InputSize;
  /** Content before control text, such as icons. */
  startContent?: ReactNode;
  /** Content after control text, such as a named action. */
  endContent?: ReactNode;
  /** Visual value lifecycle; pair non-default states with `stateIndicator` text. */
  surfaceState?: SurfaceState | undefined;
  /** Short non-interactive status inside the well, announced as a description. */
  stateIndicator?: ReactNode | undefined;
  /** Classes for inner parts, keyed by part. */
  classNames?: ClassNames<
    "label" | "shell" | "start" | "control" | "end" | "stateIndicator" | "description" | "error"
  >;
};

export function Input({
  classNames,
  label,
  visuallyHidden,
  description,
  error,
  size = "md",
  disabled,
  className,
  startContent,
  endContent,
  surfaceState,
  stateIndicator,
  "aria-describedby": callerDescription,
  "aria-invalid": callerAriaInvalid,
  ...props
}: InputProps) {
  const indicatorId = useId();
  const { invalid, ariaInvalid } = resolveInvalid(Boolean(error), callerAriaInvalid);
  const hasIndicator = hasSlot(stateIndicator);
  const described = joinIds(hasIndicator ? indicatorId : null, callerDescription);
  return (
    <Field.Root
      {...kb(
        "input",
        {
          size,
          invalid,
          "start-adornment": Boolean(startContent),
          "end-adornment": Boolean(endContent),
          "state-indicator": hasIndicator,
          "kb-surface-state": surfaceStateAttr(surfaceState),
        },
        className,
      )}
      invalid={invalid}
      disabled={Boolean(disabled)}
    >
      <Field.Label
        className={clsx("kb-input-label", classNames?.label, visuallyHidden && "kb-sr-only")}
      >
        {label}
      </Field.Label>
      <div className={clsx("kb-input-shell", classNames?.shell)}>
        {startContent && (
          <span className={clsx("kb-input-start", classNames?.start)}>{startContent}</span>
        )}
        <BaseInput
          {...props}
          aria-describedby={described}
          aria-invalid={ariaInvalid}
          render={
            props.render ??
            (typeof ariaInvalid === "string" ? <input aria-invalid={ariaInvalid} /> : undefined)
          }
          className={clsx("kb-input-control", classNames?.control)}
          data-kb-surface="recessed"
        />
        {(hasIndicator || endContent) && (
          <span className={clsx("kb-input-end", classNames?.end)}>
            {hasIndicator && (
              <span
                id={indicatorId}
                aria-hidden="true"
                className={clsx("kb-input-state-indicator", classNames?.stateIndicator)}
              >
                {stateIndicator}
              </span>
            )}
            {endContent}
          </span>
        )}
      </div>
      {description ? (
        <Field.Description className={clsx("kb-input-description", classNames?.description)}>
          {description}
        </Field.Description>
      ) : null}
      {error ? (
        <Field.Error className={clsx("kb-input-error", classNames?.error)} match>
          {error}
        </Field.Error>
      ) : null}
    </Field.Root>
  );
}
