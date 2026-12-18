import { Dialog as Base } from "@base-ui/react/dialog";
import { clsx } from "clsx";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useRef,
  useState,
} from "react";
import type { ClassNames } from "../../utils/kb";
import { clearFloatingRim, updateFloatingRim } from "../../utils/motion/floatingRim";
import { useMergeRefs } from "../../utils/useMergeRefs";
import { useDrawerDismiss } from "./useDrawerDismiss";

export type DialogProps = Base.Root.Props;
export type DialogTriggerProps = Base.Trigger.Props;
export type DialogCloseProps = Base.Close.Props;
export type DialogTitleProps = Omit<Base.Title.Props, "className"> & {
  /** Plain class string; Base UI's function form is not supported. */
  className?: string;
};
export type DialogDescriptionProps = Omit<Base.Description.Props, "className"> & {
  /** Plain class string; Base UI's function form is not supported. */
  className?: string;
};
export type DialogActionsProps = ComponentProps<"div">;
export type DialogSectionProps = ComponentProps<"div">;

export type DialogContentProps = Omit<Base.Popup.Props, "className" | "title"> & {
  /** Centered dialog or responsive drawer that becomes a bottom sheet at 550px and below. */
  layout?: "center" | "drawer";
  /** Accessible name; mutually exclusive with a composed Dialog.Title. */
  title?: ReactNode;
  /** Accessible description; mutually exclusive with a composed Dialog.Description. */
  description?: ReactNode;
  /** Plain class string; Base UI's function form is not supported. */
  className?: string;
  /** Portal target; defaults to document.body. */
  container?: Base.Portal.Props["container"];
  /** Classes for inner parts, keyed by part. */
  classNames?: ClassNames<"backdrop">;
};

const DialogDismissContext = createContext<(() => void) | undefined>(undefined);

function DialogRoot({ open, defaultOpen = false, onOpenChange, ...props }: DialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const currentOpen = isControlled ? open : uncontrolledOpen;

  const handleOpenChange: DialogProps["onOpenChange"] = (nextOpen, eventDetails) => {
    if (!isControlled) setUncontrolledOpen(nextOpen);
    onOpenChange?.(nextOpen, eventDetails);
  };

  function dismiss() {
    if (!isControlled) setUncontrolledOpen(false);
    onOpenChange?.(false, { reason: "close-press" } as Parameters<
      NonNullable<DialogProps["onOpenChange"]>
    >[1]);
  }

  return (
    <DialogDismissContext.Provider value={dismiss}>
      <Base.Root {...props} open={currentOpen} onOpenChange={handleOpenChange} />
    </DialogDismissContext.Provider>
  );
}

function DialogTrigger(props: DialogTriggerProps) {
  return <Base.Trigger {...props} />;
}

function DialogClose(props: DialogCloseProps) {
  return <Base.Close {...props} />;
}

function DialogTitle({ className, ...props }: DialogTitleProps) {
  return <Base.Title {...props} className={clsx("kb-dialog-title", className)} />;
}

function DialogDescription({ className, ...props }: DialogDescriptionProps) {
  return <Base.Description {...props} className={clsx("kb-dialog-description", className)} />;
}

function DialogActions({ className, ...props }: DialogActionsProps) {
  return <div {...props} className={clsx("kb-dialog-actions", className)} />;
}

function DialogHeader({ className, ...props }: DialogSectionProps) {
  return <div {...props} className={clsx("kb-dialog-header", className)} />;
}
function DialogBody({ className, ...props }: DialogSectionProps) {
  return <div {...props} className={clsx("kb-dialog-body", className)} />;
}
function DialogFooter({ className, ...props }: DialogSectionProps) {
  return <div {...props} className={clsx("kb-dialog-footer", className)} />;
}

function DialogContent({
  layout = "center",
  classNames,
  title,
  description,
  container,
  children,
  className,
  onPointerDown,
  onPointerMove,
  onPointerLeave,
  ref,
  ...props
}: DialogContentProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const mergedRef = useMergeRefs(popupRef, ref);
  const dismiss = useContext(DialogDismissContext);
  const dragHandlers = useDrawerDismiss(popupRef, layout === "drawer" && Boolean(dismiss), () =>
    dismiss?.(),
  );
  const hasTitle = title != null && title !== "";
  const hasDescription = description != null && description !== "";
  const heading = (
    <>
      {hasTitle ? <DialogTitle>{title}</DialogTitle> : null}
      {hasDescription ? <DialogDescription>{description}</DialogDescription> : null}
    </>
  );
  return (
    <Base.Portal container={container}>
      <Base.Backdrop className={clsx("kb-dialog-backdrop", classNames?.backdrop)} />
      <Base.Popup
        {...props}
        ref={mergedRef}
        data-layout={layout}
        data-kb-surface="floating"
        data-kb-overlay-surface=""
        onPointerDown={(event) => {
          dragHandlers.onPointerDown?.(event);
          onPointerDown?.(event);
        }}
        onPointerMove={(event) => {
          updateFloatingRim(event);
          onPointerMove?.(event);
        }}
        onPointerLeave={(event) => {
          clearFloatingRim(event);
          onPointerLeave?.(event);
        }}
        className={clsx("kb-dialog-popup", className)}
      >
        {layout === "drawer" && (hasTitle || hasDescription) ? (
          <DialogHeader>{heading}</DialogHeader>
        ) : (
          heading
        )}
        {children}
      </Base.Popup>
    </Base.Portal>
  );
}

export const Dialog = Object.assign(DialogRoot, {
  Trigger: DialogTrigger,
  Content: DialogContent,
  Title: DialogTitle,
  Description: DialogDescription,
  Close: DialogClose,
  Actions: DialogActions,
  Header: DialogHeader,
  Body: DialogBody,
  Footer: DialogFooter,
});
