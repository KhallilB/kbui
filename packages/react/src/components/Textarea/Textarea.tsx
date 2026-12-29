import { clsx } from "clsx";
import {
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  useId,
  useRef,
  useSyncExternalStore,
} from "react";
import { joinIds } from "../../utils/joinIds";
import { type ClassNames, kb, resolveInvalid } from "../../utils/kb";
import { useMergeRefs } from "../../utils/useMergeRefs";
import { useAutoGrow } from "./useAutoGrow";

export type TextareaResize = "vertical" | "none" | "both";
export type TextareaPart = "label" | "control" | "description" | "error";

export interface TextareaProps extends Omit<ComponentProps<"textarea">, "children"> {
  /** Visible field label and accessible name. */
  label: string;
  /** Hide the label visually while keeping its accessible name. */
  visuallyHidden?: boolean | undefined;
  /** Supporting helper text below the textarea. */
  description?: string | undefined;
  /** Validation error message; marks the textarea invalid. */
  error?: string | undefined;
  /** Drag-resize axis for the native textarea. */
  resize?: TextareaResize | undefined;
  /** Grow with content, never below `rows`, up to `maxRows`, then scroll; `resize` is ignored. */
  autoGrow?: boolean | undefined;
  /** Row cap for `autoGrow`; unbounded when unset, never below `rows`. */
  maxRows?: number | undefined;
  /** Called with the current value and key event when the submit shortcut is pressed. */
  onSubmitShortcut?:
    | ((value: string, event: KeyboardEvent<HTMLTextAreaElement>) => void)
    | undefined;
  /** Shortcut for `onSubmitShortcut`: Command+Enter on Apple platforms, else Control+Enter. */
  submitShortcut?: "mod+enter" | undefined;
  /** Callback fired with the next string value on change. */
  onValueChange?: ((value: string) => void) | undefined;
  /** Root wrapper class name. */
  className?: string | undefined;
  /** Classes for the label, control, description and error slots. */
  classNames?: ClassNames<TextareaPart> | undefined;
}

const isApple = () => /mac|iphone|ipad|ipod/i.test(navigator.platform);
const neverChanges = () => () => {};

const isModEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
  const { key, metaKey, ctrlKey, altKey, shiftKey, repeat, nativeEvent } = event;
  if (key !== "Enter" || altKey || shiftKey || repeat || event.isDefaultPrevented()) return false;
  // Safari reports the Enter that ends a composition as keyCode 229 without isComposing.
  if (nativeEvent.isComposing || nativeEvent.keyCode === 229) return false;
  return isApple() ? metaKey && !ctrlKey : ctrlKey && !metaKey;
};

/** Labelled multiline text control with associated helper and error messages. */
export const Textarea = ({
  ref,
  id,
  label,
  visuallyHidden,
  description,
  error,
  resize = "vertical",
  rows = 4,
  autoGrow,
  maxRows,
  onSubmitShortcut,
  submitShortcut = "mod+enter",
  onKeyDown,
  style,
  disabled,
  readOnly,
  onChange,
  onValueChange,
  className,
  classNames,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": callerAriaInvalid,
  "aria-keyshortcuts": ariaKeyShortcuts,
  ...props
}: TextareaProps) => {
  const reactId = useId();
  const controlRef = useRef<HTMLTextAreaElement>(null);
  const mergedRef = useMergeRefs(controlRef, ref);
  // A caller-set height wins, as it does over `field-sizing: content`.
  useAutoGrow(
    controlRef,
    Boolean(autoGrow) && style?.height === undefined && style?.blockSize === undefined,
    style?.height,
  );
  // The server cannot know the platform, so hydration corrects its guess.
  const apple = useSyncExternalStore(neverChanges, isApple, () => false);
  const controlId = id ?? `kb-textarea-${reactId}`;
  const { invalid, ariaInvalid } = resolveInvalid(Boolean(error), callerAriaInvalid);
  const descriptionId = description ? `${controlId}-description` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = joinIds(descriptionId, errorId, ariaDescribedBy);

  return (
    <div
      {...kb(
        "textarea",
        {
          resize: autoGrow ? "none" : resize,
          autogrow: autoGrow,
          invalid,
          disabled,
          readonly: readOnly,
        },
        className,
      )}
    >
      <label
        htmlFor={controlId}
        className={clsx("kb-textarea-label", visuallyHidden && "kb-sr-only", classNames?.label)}
      >
        {label}
      </label>
      <textarea
        {...props}
        ref={mergedRef}
        id={controlId}
        rows={rows}
        style={
          autoGrow
            ? ({
                "--_kb-textarea-rows": rows,
                "--_kb-textarea-max-rows":
                  maxRows === undefined ? undefined : Math.max(rows, maxRows),
                ...style,
              } as CSSProperties)
            : style
        }
        disabled={disabled}
        readOnly={readOnly}
        aria-invalid={ariaInvalid}
        aria-describedby={describedBy}
        aria-keyshortcuts={
          onSubmitShortcut ? (apple ? "Meta+Enter" : "Control+Enter") : ariaKeyShortcuts
        }
        className={clsx("kb-textarea-control", classNames?.control)}
        data-kb-surface="recessed"
        onChange={(event) => {
          onChange?.(event);
          onValueChange?.(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (!onSubmitShortcut || submitShortcut !== "mod+enter" || !isModEnter(event)) return;
          if (readOnly || event.currentTarget.matches(":disabled")) return;
          event.preventDefault();
          onSubmitShortcut(event.currentTarget.value, event);
        }}
      />
      {description ? (
        <p id={descriptionId} className={clsx("kb-textarea-description", classNames?.description)}>
          {description}
        </p>
      ) : null}
      {error ? (
        <div id={errorId} className={clsx("kb-textarea-error", classNames?.error)}>
          {error}
        </div>
      ) : null}
    </div>
  );
};
