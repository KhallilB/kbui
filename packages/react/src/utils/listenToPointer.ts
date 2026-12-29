export function listenToPointer(
  view: Window & typeof globalThis,
  move: (event: PointerEvent) => void,
  finish: (event: PointerEvent) => void,
  cancel: (event: PointerEvent) => void,
) {
  const controller = new view.AbortController();
  const options = { capture: true, signal: controller.signal };
  view.addEventListener("pointermove", move, { ...options, passive: true });
  view.addEventListener("pointerup", finish, options);
  view.addEventListener("pointercancel", cancel, options);
  return () => controller.abort();
}
