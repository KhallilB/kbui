/** Words inside `els` that the browser split across lines, as `"word" in <text>`. */
export function brokenWords(els: Iterable<Element>): string[] {
  const broken: string[] = [];
  for (const el of els) {
    const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? "";
      for (const match of text.matchAll(/\S+/g)) {
        const range = el.ownerDocument.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
        if (lines.size > 1) broken.push(`"${match[0]}" in ${el.textContent?.trim()}`);
      }
    }
  }
  return broken;
}

/** Let the browser composite translucent OKLab tints into sRGB before measuring text contrast. */
export function textContrast(text: Element): number {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("Missing canvas context");
  const layers = [];
  for (let el: Element | null = text; el; el = el.parentElement) {
    layers.unshift(getComputedStyle(el).backgroundColor);
  }
  const luminance = () => {
    const [r = 0, g = 0, b = 0] = Array.from(context.getImageData(0, 0, 1, 1).data, (value) => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const color of ["Canvas", ...layers]) {
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
  }
  const background = luminance();
  context.fillStyle = getComputedStyle(text).color;
  context.fillRect(0, 0, 1, 1);
  const foreground = luminance();
  return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
}
