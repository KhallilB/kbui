import { NumberField as Base } from "@base-ui/react/number-field";
import { clsx } from "clsx";
import { type ComponentProps, type ReactNode, type Ref, useId } from "react";
import {
  type ClassNames,
  hasSlot,
  kb,
  resolveInvalid,
  type SurfaceState,
  surfaceStateAttr,
} from "../../utils/kb";

export type NumberFieldSize = "sm" | "md" | "lg";
export type NumberFieldProps = Omit<
  ComponentProps<"div">,
  "onChange" | "children" | "defaultValue"
> & {
  /** Accessible label for the numeric input. */
  label: string;
  /** Controlled number; null represents an empty field. */
  value: number | null;
  /** Receives numeric edits and null on clearing. */
  onValueChange: (value: number | null) => void;
  /** Lower stepping bound; typed drafts remain visible outside it. */
  min?: number;
  /** Upper stepping bound; typed drafts remain visible outside it. */
  max?: number;
  /** Step for buttons and arrows; defaults to one. */
  step?: number;
  /** Locale for numeric editing and display. */
  locale?: Intl.LocalesArgument;
  /** Native form field name. */
  name?: string;
  /** External native form identifier. */
  form?: string;
  /** Require a value for native form validation. */
  required?: boolean;
  /** Disable editing, stepping and form submission. */
  disabled?: boolean;
  /** Preserve value while blocking edits and stepping. */
  readOnly?: boolean;
  /** Keep label accessible while hiding it visually. */
  visuallyHidden?: boolean;
  /** Help associated with the visible input. */
  description?: string;
  /** Invalid message; callers own business validation. */
  error?: string;
  /** Control height; defaults to md. */
  size?: NumberFieldSize;
  /** Class on the visible numeric input. */
  inputClassName?: string;
  /** Class on the group containing the input and steppers. */
  groupClassName?: string;
  /** Ref to the visible input; root ref targets the outer div. */
  inputRef?: Ref<HTMLInputElement>;
  /** Native input extensions; value and behavior remain controlled. */
  inputProps?: Omit<
    Base.Input.Props,
    | "className"
    | "render"
    | "value"
    | "defaultValue"
    | "onChange"
    | "id"
    | "ref"
    | "type"
    | "disabled"
    | "readOnly"
    | "required"
    | "name"
  >;
  /** Localized decrement action; defaults to Decrease plus label. */
  decrementLabel?: string;
  /** Localized increment action; defaults to Increase plus label. */
  incrementLabel?: string;
  /** Visual value lifecycle; pair non-default states with `stateIndicator` text. */
  surfaceState?: SurfaceState | undefined;
  /** Short non-interactive status beside the value, announced as a description. */
  stateIndicator?: ReactNode | undefined;
  /** Classes for inner parts, keyed by part. */
  classNames?: ClassNames<
    | "label"
    | "group"
    | "input"
    | "editor"
    | "decrement"
    | "increment"
    | "stateIndicator"
    | "description"
    | "error"
  >;
};

export function NumberField({
  classNames,
  label,
  value,
  onValueChange,
  min,
  max,
  step = 1,
  locale,
  name,
  form,
  required,
  disabled = false,
  readOnly = false,
  visuallyHidden,
  description,
  error,
  size = "md",
  inputClassName,
  groupClassName,
  inputRef,
  inputProps,
  decrementLabel = `Decrease ${label}`,
  incrementLabel = `Increase ${label}`,
  surfaceState,
  stateIndicator,
  className,
  "aria-describedby": callerDescription,
  "aria-invalid": callerAriaInvalid,
  ...props
}: NumberFieldProps) {
  const id = useId();
  const { invalid, ariaInvalid } = resolveInvalid(
    Boolean(error),
    inputProps?.["aria-invalid"] ?? callerAriaInvalid,
  );
  const hasIndicator = hasSlot(stateIndicator);
  const described =
    [
      hasIndicator ? `${id}-state` : null,
      description ? `${id}-description` : null,
      error ? `${id}-error` : null,
      callerDescription,
      inputProps?.["aria-describedby"],
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div
      {...props}
      {...kb(
        "numberfield",
        {
          size,
          disabled,
          readonly: readOnly,
          invalid,
          "state-indicator": hasIndicator,
          "kb-surface-state": surfaceStateAttr(surfaceState),
        },
        className,
      )}
    >
      <label
        htmlFor={id}
        className={clsx("kb-numberfield-label", classNames?.label, visuallyHidden && "kb-sr-only")}
      >
        {label}
      </label>
      <Base.Root
        id={id}
        value={value}
        onValueChange={(next) => {
          if (!disabled && !readOnly) onValueChange(next);
        }}
        min={min}
        max={max}
        step={step}
        smallStep={step}
        largeStep={step * 10}
        locale={locale}
        name={name}
        form={form}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        snapOnStep
        allowOutOfRange
        allowWheelScrub={false}
        className={clsx("kb-numberfield-editor", classNames?.editor)}
      >
        <Base.Group
          className={clsx("kb-numberfield-group", classNames?.group, groupClassName)}
          data-kb-surface="recessed"
        >
          <Base.Decrement
            aria-label={decrementLabel}
            className={clsx("kb-numberfield-decrement", classNames?.decrement)}
          >
            −
          </Base.Decrement>
          <Base.Input
            {...inputProps}
            ref={inputRef}
            aria-describedby={described}
            aria-invalid={ariaInvalid}
            className={clsx("kb-numberfield-input", classNames?.input, inputClassName)}
          />
          {hasIndicator && (
            <span
              id={`${id}-state`}
              aria-hidden="true"
              className={clsx("kb-numberfield-state-indicator", classNames?.stateIndicator)}
            >
              {stateIndicator}
            </span>
          )}
          <Base.Increment
            aria-label={incrementLabel}
            className={clsx("kb-numberfield-increment", classNames?.increment)}
          >
            +
          </Base.Increment>
        </Base.Group>
      </Base.Root>
      {description && (
        <p
          id={`${id}-description`}
          className={clsx("kb-numberfield-description", classNames?.description)}
        >
          {description}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={clsx("kb-numberfield-error", classNames?.error)}>
          {error}
        </p>
      )}
    </div>
  );
}
