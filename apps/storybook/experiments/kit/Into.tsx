import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Draws a flat picture inside another element, so it can sit where the live object would. */
export function Into({
  holder,
  children,
}: {
  holder: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const [place, setPlace] = useState<HTMLElement | null>(null);
  // The holder is often a later sibling, whose ref is not attached yet in a layout effect.
  useEffect(() => setPlace(holder.current), [holder]);
  return place && createPortal(children, place);
}
