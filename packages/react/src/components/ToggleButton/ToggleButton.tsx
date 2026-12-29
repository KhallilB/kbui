import { mergeProps } from "@base-ui/react/merge-props";
import { Toggle as Base } from "@base-ui/react/toggle";
import { type ComponentProps, type ReactNode, type Ref, useId, useRef } from "react";
import { joinIds } from "../../utils/joinIds";
import { hasSlot, kb } from "../../utils/kb";
import { useResinSurface } from "../../utils/resin/useResinSurface";
import { useMergeRefs } from "../../utils/useMergeRefs";

export type ToggleButtonSize = "sm" | "md" | "lg";

type ManagedProp = "aria-pressed" | "form" | "nativeButton" | "render" | "role" | "type";

export type ToggleButtonProps<Value extends string = string> = Omit<
  Base.Props<Value>,
  "className" | ManagedProp
> &
  Partial<Record<ManagedProp, never>> & {
    /** Control height on the shared sm, md and lg scale. */
    size?: ToggleButtonSize | undefined;
    /** Extra class on the button. */
    className?: string | undefined;
    /** Ref to the underlying button. */
    ref?: Ref<HTMLButtonElement> | undefined;
    /** Short non-interactive status on the cap, announced as a description, not the name. */
    stateIndicator?: ReactNode | undefined;
  };

/** A button with a persistent pressed state and a stable name. */
export function ToggleButton<Value extends string = string>({
  children,
  className,
  disabled,
  hidden,
  size = "md",
  stateIndicator,
  "aria-pressed": _ariaPressed,
  form: _form,
  nativeButton: _nativeButton,
  render: _render,
  role: _role,
  type: _type,
  ...props
}: ToggleButtonProps<Value>) {
  return (
    <Base
      {...props}
      hidden={hidden}
      disabled={disabled || hidden}
      {...kb("togglebutton", { size }, className)}
      render={(elementProps, state) => (
        <ToggleSurface {...elementProps} {...state} stateIndicator={stateIndicator}>
          {children}
        </ToggleSurface>
      )}
    />
  );
}

function ToggleSurface({
  pressed,
  children,
  ref,
  stateIndicator,
  "aria-describedby": callerDescription,
  ...props
}: ComponentProps<"button"> & {
  pressed: boolean;
  stateIndicator?: ReactNode | undefined;
}) {
  const indicatorId = useId();
  const hasIndicator = hasSlot(stateIndicator);
  const described = joinIds(hasIndicator ? indicatorId : null, callerDescription);
  const root = useRef<HTMLButtonElement>(null);
  const mergedRef = useMergeRefs(root, ref);
  const material = pressed ? "raised" : "flush";
  const { handlers, labelStyle } = useResinSurface(root, { material, disabled: props.disabled });
  return (
    <button
      {...mergeProps<"button">(handlers, props)}
      ref={mergedRef}
      aria-describedby={described}
      data-kb-surface={material}
    >
      <span className="kb-togglebutton-indicator" style={labelStyle}>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="m3 8 3 3 7-7" />
        </svg>
      </span>
      <span className="kb-togglebutton-label" style={labelStyle}>
        {children}
      </span>
      {hasIndicator && (
        <span
          id={indicatorId}
          aria-hidden="true"
          className="kb-togglebutton-state-indicator"
          style={labelStyle}
        >
          {stateIndicator}
        </span>
      )}
    </button>
  );
}
