import { expect } from "storybook/test";

export function expectRing(control: Element, offset = "-2px") {
  const style = getComputedStyle(control);
  expect(style.outlineWidth).toBe("2px");
  expect(style.outlineOffset).toBe(offset);
}

export function expectSource(code: HTMLElement | null | undefined, source: string) {
  expect(code?.textContent).toBe(source);
  expect(code?.innerText).toBe(source);
}
