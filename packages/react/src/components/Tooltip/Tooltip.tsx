import { Tooltip as Base } from "@base-ui/react/tooltip";
import { clsx } from "clsx";
import { cloneElement, type ReactElement, type ReactNode, type Ref, useId, useState } from "react";

/** An optional description; the trigger still needs its own accessible name. */
export type TooltipProps = {
  /** Text shown in the popup. */
  content: ReactNode;
  /** The element that shows the tooltip on hover and focus. */
  children: ReactElement;
  /** Portal target for nested consumer themes. */
  container?: Base.Portal.Props["container"];
  /** Plain class on popup slot. */
  className?: string;
  /** Side of the trigger the popup prefers. */
  side?: Base.Positioner.Props["side"];
  /** Hover delay in ms before opening. */
  delay?: number;
  /** Ref forwarded to the popup element. */
  ref?: Ref<HTMLDivElement>;
};

export function Tooltip({
  content,
  children,
  side = "top",
  delay = 400,
  container,
  className,
  ref,
}: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = children as ReactElement<{ "aria-describedby"?: string }>;
  const description = [trigger.props["aria-describedby"], id].filter(Boolean).join(" ");
  return (
    <Base.Root onOpenChange={setOpen}>
      <Base.Trigger
        delay={delay}
        render={open ? cloneElement(trigger, { "aria-describedby": description }) : trigger}
      />
      <Base.Portal container={container}>
        <Base.Positioner side={side} sideOffset={6}>
          <Base.Popup
            ref={ref}
            id={id}
            role="tooltip"
            data-kb-surface="floating"
            className={clsx("kb-tooltip", className)}
          >
            {content}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
