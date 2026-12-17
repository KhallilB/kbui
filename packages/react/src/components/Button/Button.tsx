import { Button as Base } from "@base-ui/react/button";
import { mergeProps } from "@base-ui/react/merge-props";
import {
  Children,
  cloneElement,
  isValidElement,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  useRef,
} from "react";
import { kb } from "../../utils/kb";
import { useResinSurface } from "../../utils/resin/useResinSurface";
import { useMergeRefs } from "../../utils/useMergeRefs";
import { Spinner } from "../Spinner/Spinner";
import { useTouchRelease } from "./useTouchRelease";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

type ButtonBaseProps = Omit<Base.Props, "className"> & {
  /** Plain class string; Base UI's function form is not supported. */
  className?: string | undefined;
  /** Action emphasis: primary main, secondary supporting, ghost quiet, danger destructive. */
  variant?: ButtonVariant | undefined;
  /** Shows progress and blocks activation while preserving the action name and focus. */
  loading?: boolean | undefined;
};

/** Navigation use: pass render={<a href/>} nativeButton={false} role="link". Icon size needs aria-label. */
export type ButtonProps = ButtonBaseProps &
  (
    | {
        /** Height and padding scale; icon is a square for a lone icon. */
        size?: Exclude<ButtonSize, "icon"> | undefined;
      }
    | { size: "icon"; "aria-label": string }
  );

const busyState = { "aria-busy": true, "aria-disabled": true } as const;

function loadingContent(children: ReactNode) {
  return (
    <>
      {children}
      <Spinner className="kb-button-spinner" decorative size="sm" tone="current" />
    </>
  );
}

function blockActivation(event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function loadingElement(element: ReactElement, fallbackChildren?: ReactNode) {
  const target = isValidElement(element) ? element : Children.toArray(element)[0];
  if (!isValidElement<Base.Props>(target)) return element;

  return cloneElement(target, {
    ...busyState,
    onClickCapture: blockActivation,
    onAuxClickCapture: blockActivation,
    children: loadingContent(
      target.props.children === undefined ? fallbackChildren : target.props.children,
    ),
  });
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  loading = false,
  ref,
  ...props
}: ButtonProps) {
  const root = useRef<HTMLElement>(null);
  const mergedRef = useMergeRefs(root, ref);
  const material = variant === "secondary" ? "flush" : variant === "ghost" ? "ghost" : "raised";
  const { handlers, labelStyle } = useResinSurface(root, {
    material,
    disabled: loading || props.disabled,
  });
  const touch = useTouchRelease(material === "raised" && !loading && !props.disabled);
  const styleProps = kb("button", { variant, size, loading, "kb-surface": material }, className);
  if (!loading) {
    const { children, onClickCapture, render, style, ...baseProps } = props;
    const label = (content: ReactNode) =>
      content == null || props.dangerouslySetInnerHTML ? (
        content
      ) : (
        <span className="kb-button-label" style={labelStyle}>
          {content}
        </span>
      );
    const labelRender: Base.Props["render"] =
      isValidElement<Base.Props>(render) &&
      render.props.children !== undefined &&
      !render.props.dangerouslySetInnerHTML
        ? cloneElement(render, { children: label(render.props.children) })
        : render;
    return (
      <Base
        {...mergeProps<"button">(handlers, touch, baseProps)}
        onClickCapture={(event) => {
          touch.onClickCapture(event);
          if (!event.isPropagationStopped()) onClickCapture?.(event);
        }}
        {...styleProps}
        ref={mergedRef}
        style={style}
        render={labelRender}
      >
        {label(children)}
      </Base>
    );
  }

  const { children, disabled, focusableWhenDisabled, render, ...baseProps } = props;
  const loadingRender: Base.Props["render"] =
    typeof render === "function"
      ? (elementProps, state) => loadingElement(render(elementProps, state), children)
      : render && loadingElement(render, children);

  return (
    <Base
      {...baseProps}
      {...styleProps}
      ref={mergedRef}
      {...busyState}
      disabled
      focusableWhenDisabled={!disabled || focusableWhenDisabled}
      render={loadingRender}
    >
      {loadingRender ? children : loadingContent(children)}
    </Base>
  );
}
