import { expect } from "storybook/test";
import { brokenWords } from "./text-check";

const targetSelector =
  "a[href], button, input:not([type='hidden']), select, textarea, [tabindex]:not([tabindex='-1'])";

// Fails on sideways overflow, pointer targets under 24px (WCAG 2.5.8) or overlapping targets.
export function expectUsable(frame: HTMLElement) {
  expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
  const box = frame.getBoundingClientRect();
  const targets = [...frame.querySelectorAll<HTMLElement>(targetSelector)]
    .filter((el) => !el.closest("[aria-hidden='true'], [hidden]"))
    .map((el) => ({ el, rect: el.getBoundingClientRect() }));
  expect(targets.length).toBeGreaterThan(0);
  for (const { el, rect } of targets) {
    const name =
      el.getAttribute("aria-label") ?? el.closest("label")?.textContent ?? el.textContent;
    expect(rect.width, `${name} width`).toBeGreaterThanOrEqual(24);
    expect(rect.height, `${name} height`).toBeGreaterThanOrEqual(24);
    expect(rect.left, `${name} left`).toBeGreaterThanOrEqual(box.left - 0.5);
    expect(rect.right, `${name} right`).toBeLessThanOrEqual(box.right + 0.5);
  }
  const overlaps: string[] = [];
  for (const [i, a] of targets.entries()) {
    for (const b of targets.slice(i + 1)) {
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const overlapX = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const overlapY = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (overlapX > 0.5 && overlapY > 0.5) {
        overlaps.push(`${a.el.textContent} overlaps ${b.el.textContent}`);
      }
    }
  }
  expect(overlaps).toEqual([]);
}
export function expectSectionLayout(section: HTMLElement) {
  const header = section.querySelector(".kb-formsection-header")?.getBoundingClientRect();
  const body = section.querySelector(".kb-formsection-body")?.getBoundingClientRect();
  if (!header || !body) throw new Error("Expected section header and body");
  if (section.getBoundingClientRect().width < 640) {
    expect(body.top).toBeGreaterThanOrEqual(header.bottom);
    expect(body.width).toBeCloseTo(header.width, 0);
  } else {
    expect(body.top).toBeCloseTo(header.top, 0);
    expect(body.left).toBeGreaterThan(header.right);
    expect(body.width / header.width).toBeCloseTo(2, 1);
  }
}

export function expectWholeWords(canvas: HTMLElement) {
  for (const selector of ["thead th", "tbody td", "tbody th"]) {
    const cells = canvas.querySelectorAll(selector);
    if (selector !== "tbody th") expect(cells.length, selector).toBeGreaterThan(0);
    expect(brokenWords(cells)).toEqual([]);
  }
}

export function tokenLength(container: HTMLElement, token: string) {
  const probe = document.createElement("span");
  probe.style.cssText = `position:absolute;visibility:hidden;width:var(${token})`;
  container.append(probe);
  const width = getComputedStyle(probe).width;
  probe.remove();
  expect(Number.parseFloat(width), token).toBeGreaterThan(0);
  return width;
}
