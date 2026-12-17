import { clsx } from "clsx";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type ClassNames, kb } from "../../utils/kb";
import { Button } from "../Button/Button";
import { Callout } from "../Callout/Callout";
import { Dialog, type DialogContentProps, type DialogTriggerProps } from "../Dialog/Dialog";

export type ConfirmActionSlot = "popup" | "backdrop" | "details" | "error";

/** Destructive action behind a modal confirmation; the trigger only opens it. */
export type ConfirmActionProps = Omit<
  DialogTriggerProps,
  "className" | "title" | "children" | "handle" | "payload"
> & {
  /** Trigger text; also the confirm button text unless confirmLabel is set. */
  children: ReactNode;
  /** Plain class string for the trigger. */
  className?: string | undefined;
  /** Dialog heading and accessible name; ask the question the action settles. */
  title: ReactNode;
  /** Consequence of confirming; the dialog's accessible description. */
  description?: ReactNode | undefined;
  /** Further consequence detail, such as what else is removed. */
  details?: ReactNode | undefined;
  /** Runs the action. Throw or reject to keep the dialog open with an error. */
  onConfirm: () => unknown;
  /** Runs once after success, after the dialog has closed; remove the trigger here. */
  onConfirmed?: (() => void) | undefined;
  /** Confirm button text; defaults to the trigger's children. */
  confirmLabel?: ReactNode | undefined;
  /** Confirm button text while the action runs; defaults to confirmLabel. */
  pendingLabel?: ReactNode | undefined;
  /** Confirm button text briefly shown after success. */
  confirmedLabel?: string | undefined;
  /** Cancel button text. */
  cancelLabel?: ReactNode | undefined;
  /** Alert shown after a failure; a function receives the thrown reason. */
  errorMessage?: ReactNode | ((error: unknown) => ReactNode) | undefined;
  /** Controlled visibility. */
  open?: boolean | undefined;
  /** Initial visibility when uncontrolled. */
  defaultOpen?: boolean | undefined;
  /** Receives each requested visibility change, including the close after success. */
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** Focus target after closing; set it when success removes the trigger. */
  finalFocus?: DialogContentProps["finalFocus"] | undefined;
  /** Portal target; defaults to document.body. */
  container?: DialogContentProps["container"] | undefined;
  /** Classes for inner parts, keyed by part. */
  classNames?: ClassNames<ConfirmActionSlot> | undefined;
};

type Phase = "ready" | "pending" | "confirmed";

const CONFIRMATION_HOLD_MS = 650;
const DEFAULT_ERROR = "The action did not complete. Try again.";

export function ConfirmAction({
  title,
  description,
  details,
  onConfirm,
  onConfirmed,
  confirmLabel,
  pendingLabel,
  confirmedLabel = "Done",
  cancelLabel = "Cancel",
  errorMessage = DEFAULT_ERROR,
  open,
  defaultOpen = false,
  onOpenChange,
  finalFocus,
  container,
  classNames,
  className,
  children,
  render = <Button variant="danger" />,
  ...props
}: ConfirmActionProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const [phase, setPhase] = useState<Phase>("ready");
  const pending = phase === "pending";
  const confirmed = phase === "confirmed";
  const [failure, setFailure] = useState<{ reason: unknown } | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const nextResize = useRef<{ from: string; phase: Phase } | undefined>(undefined);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Blocks activation and dismissal through the success hold.
  const submitting = useRef(false);
  const succeeded = useRef(false);
  const mounted = useRef(true);
  const isOpen = open ?? uncontrolledOpen;
  const openNow = useRef(isOpen);
  const latestConfirmed = useRef(onConfirmed);
  const [confirmedCount, setConfirmedCount] = useState(0);
  useEffect(() => {
    openNow.current = isOpen;
    latestConfirmed.current = onConfirmed;
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(closeTimer.current);
    };
  }, []);
  // An effect, so the popup has unmounted before the caller removes the trigger.
  useEffect(() => {
    if (confirmedCount > 0) latestConfirmed.current?.();
  }, [confirmedCount]);

  const confirmText = confirmLabel ?? children;
  const pendingText = pendingLabel ?? confirmText;

  function captureActionWidth(nextPhase: Phase) {
    const button = action.current;
    if (!button || (nextPhase !== "confirmed" && pendingText === confirmText)) return;
    const from = button.ownerDocument.defaultView?.getComputedStyle(button).inlineSize;
    if (from) nextResize.current = { from, phase: nextPhase };
  }

  useLayoutEffect(() => {
    const resizeState = nextResize.current;
    nextResize.current = undefined;
    if (!resizeState || resizeState.phase !== phase || !isOpen) return;
    const { from } = resizeState;
    const button = action.current;
    const view = button?.ownerDocument.defaultView;
    if (!button || !view || !button.animate) return;

    const style = view.getComputedStyle(button);
    const to = style.inlineSize;
    if (style.getPropertyValue("--kb-surface-depth-motion").trim() === "0") return;

    const time = style.getPropertyValue("--kb-motion-duration-spring-engage").trim();
    const duration = Number.parseFloat(time) * (time.endsWith("ms") ? 1 : 1000);
    if (!(duration > 0)) return;

    const easing = style.getPropertyValue("--kb-motion-easing-enter").trim();
    const resize =
      from === to
        ? undefined
        : button.animate([{ inlineSize: from }, { inlineSize: to }], { duration, easing });
    const label = button
      .querySelector(".kb-button-label")
      ?.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration, easing });
    return () => {
      resize?.cancel();
      label?.cancel();
    };
  }, [isOpen, phase]);

  function change(next: boolean) {
    if (open === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }

  async function confirm() {
    if (submitting.current || succeeded.current) return;
    submitting.current = true;
    captureActionWidth("pending");
    setPhase("pending");
    setFailure(null);
    try {
      await onConfirm();
    } catch (reason) {
      if (!mounted.current) return;
      submitting.current = false;
      captureActionWidth("ready");
      setPhase("ready");
      setFailure({ reason });
      return;
    }

    if (!mounted.current) return;
    if (!openNow.current) {
      submitting.current = false;
      setPhase("ready");
      setConfirmedCount((n) => n + 1);
      return;
    }

    succeeded.current = true;
    captureActionWidth("confirmed");
    setPhase("confirmed");
    closeTimer.current = setTimeout(() => {
      submitting.current = false;
      if (openNow.current) change(false);
    }, CONFIRMATION_HOLD_MS);
  }

  const message =
    failure && (typeof errorMessage === "function" ? errorMessage(failure.reason) : errorMessage);

  return (
    <Dialog
      open={isOpen}
      disablePointerDismissal
      onOpenChange={(next, eventDetails) => {
        if (submitting.current) {
          eventDetails.cancel();
          return;
        }
        setFailure(null);
        change(next);
      }}
      onOpenChangeComplete={(next) => {
        if (next || !succeeded.current) return;
        clearTimeout(closeTimer.current);
        submitting.current = false;
        succeeded.current = false;
        setPhase("ready");
        setConfirmedCount((n) => n + 1);
      }}
    >
      <Dialog.Trigger {...props} {...kb("confirmaction-trigger", {}, className)} render={render}>
        {children}
      </Dialog.Trigger>
      <Dialog.Content
        data-kb-surface="floating"
        data-kb-overlay-surface=""
        title={title}
        description={description}
        initialFocus={cancel}
        aria-busy={pending || undefined}
        {...(finalFocus === undefined ? {} : { finalFocus })}
        {...(container === undefined ? {} : { container })}
        {...(classNames?.backdrop ? { classNames: { backdrop: classNames.backdrop } } : {})}
        {...kb("confirmaction", { pending, confirmed }, classNames?.popup)}
      >
        {details != null ? (
          <div className={clsx("kb-confirmaction-details", classNames?.details)}>{details}</div>
        ) : null}
        {failure ? (
          <Callout
            tone="danger"
            role="alert"
            className={clsx("kb-confirmaction-error", classNames?.error)}
          >
            {message}
          </Callout>
        ) : null}
        <span role="status" className="kb-sr-only">
          {confirmed ? confirmedLabel : ""}
        </span>
        <Dialog.Actions>
          <Dialog.Close
            ref={cancel}
            render={
              <Button variant="ghost" disabled={pending || confirmed} focusableWhenDisabled />
            }
          >
            {cancelLabel}
          </Dialog.Close>
          <Button
            ref={action}
            variant="danger"
            disabled={pending || confirmed}
            focusableWhenDisabled
            onClick={() => void confirm()}
          >
            {confirmed ? confirmedLabel : pending ? pendingText : confirmText}
          </Button>
        </Dialog.Actions>
      </Dialog.Content>
    </Dialog>
  );
}
