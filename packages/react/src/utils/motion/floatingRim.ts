import type { PointerEvent as ReactPointerEvent } from "react";

type RimMoveEvent = Pick<
  ReactPointerEvent<HTMLElement>,
  "pointerType" | "clientX" | "clientY" | "currentTarget"
>;
type RimLeaveEvent = Pick<ReactPointerEvent<HTMLElement>, "currentTarget">;

export function updateFloatingRim(event: RimMoveEvent) {
  if (event.pointerType === "touch") return;
  const node = event.currentTarget;
  const rect = node.getBoundingClientRect();
  node.style.setProperty("--_kb-rim-x", `${(event.clientX - rect.left).toFixed(1)}px`);
  node.style.setProperty("--_kb-rim-y", `${(event.clientY - rect.top).toFixed(1)}px`);
  node.style.setProperty("--_kb-rim-active", "1");
}

export function clearFloatingRim(event: RimLeaveEvent) {
  event.currentTarget.style.setProperty("--_kb-rim-active", "0");
}
