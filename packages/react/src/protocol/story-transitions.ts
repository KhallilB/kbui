// Portals can mount a frame before their starting style is removed.
export async function settleTransitions(element: Element | null) {
  if (!element) return;
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  while (element.isConnected) {
    const pending = element
      .getAnimations()
      .filter(
        (animation) => animation instanceof CSSTransition && animation.playState !== "finished",
      );
    if (!pending.length) return;
    // A reversal cancels the old transition and starts a new one.
    await Promise.all(
      pending.map((animation) =>
        animation.finished.catch((error) => {
          if (error.name !== "AbortError") throw error;
        }),
      ),
    );
  }
}
