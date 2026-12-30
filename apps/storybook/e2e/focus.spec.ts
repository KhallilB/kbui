import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { expect, test } from "playwright/test";
import { internalURL as origin } from "./urls.ts";

test.use({ viewport: { width: 1280, height: 900 } });
test("compact keyboard edges and absent pointer rings", async ({ page, browserName }, testInfo) => {
  const name = browserName;
  await page.goto(
    `${origin}/storybook/iframe.html?id=site-focus-states--compact-indicators&viewMode=story&embed=true`,
  );
  const input = page.getByRole("textbox", { name: "Search orders" });
  await input.click();
  assert.equal(await input.evaluate((node) => getComputedStyle(node).outlineOffset), "-2px");
  await input.press("Tab");
  const trigger = page.getByRole("button", { name: "Row actions" });
  await expect(trigger).toBeFocused();
  assert.equal(await trigger.evaluate((node) => getComputedStyle(node).outlineOffset), "-2px");
  await trigger.press("ArrowDown");
  const item = page.getByRole("menuitem", { name: "Copy order" });
  await expect(item).toBeFocused();
  assert.equal(await item.evaluate((node) => getComputedStyle(node).outlineOffset), "-2px");
  await item.click();
  await expect(page.getByRole("menu")).toBeHidden();
  assert.equal(
    await trigger.evaluate((node) => getComputedStyle(node).outlineStyle),
    "none",
    "Mouse menu selection left a keyboard ring on the trigger",
  );
  const save = page.getByRole("button", { name: "Save order" });
  await save.click();
  assert.equal(await save.evaluate((node) => getComputedStyle(node).outlineStyle), "none");
  await save.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(save).toBeFocused();
  const keyboard = await save.evaluate((node) => ({
    width: getComputedStyle(node).outlineWidth,
    offset: getComputedStyle(node).outlineOffset,
    color: getComputedStyle(node).outlineColor,
    text: getComputedStyle(node).color,
  }));
  assert.equal(keyboard.width, "2px");
  assert.equal(keyboard.offset, "-2px");
  assert.equal(keyboard.color, keyboard.text);
  console.log(`PASS ${name}: compact keyboard edges, pointer menu/button rings absent`);
  await page.screenshot({ path: testInfo.outputPath(`focus-${name}.png`) });
});

test("installed control rings preserve signed offsets and accept theme overrides", async ({
  page,
}) => {
  await page.setContent("<main data-invalid data-readonly></main>");
  await page.addStyleTag({
    path: fileURLToPath(new URL("../../../packages/css/dist/styles.css", import.meta.url)),
  });
  await page.keyboard.press("Tab");
  for (const theme of ["light", "dark", "forced"]) {
    const forced = theme === "forced";
    await page.emulateMedia({ forcedColors: forced ? "active" : "none" });
    expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(forced);
    const failures = await page.evaluate(
      ({ theme, forced }) => {
        const root = document.querySelector("main");
        if (!root) throw new Error("Missing focus fixture");
        root.dataset.theme = theme;
        const errors: string[] = [];
        const inside = [
          "button",
          "filterchip-select",
          "filterchip-remove",
          "menu-item",
          "popover",
          "popover-body",
          "toast-action",
          "toast-close",
        ];
        const outside = [
          "link",
          "toast",
          "toast-viewport",
          "togglebutton",
          "togglebutton[aria-pressed]",
        ];
        for (const name of [...inside, ...outside]) {
          const node = document.createElement("button");
          const pressed = name === "togglebutton[aria-pressed]";
          if (forced) node.style.setProperty("forced-color-adjust", "none");
          node.className = pressed ? "kb-togglebutton" : `kb-${name}`;
          if (pressed) node.setAttribute("aria-pressed", "true");
          root.replaceChildren(node);
          node.focus();
          const style = getComputedStyle(node);
          const defaultColor = pressed ? "var(--kb-color-accent-ink)" : "currentColor";
          const defaultOffset = inside.includes(name) ? "-2px" : "2px";
          for (const custom of [false, true]) {
            root.style.cssText = custom
              ? "--kb-control-focus-ring: rgb(12, 34, 56); --kb-control-focus-offset: 5px"
              : "";
            const offset = custom ? "5px" : defaultOffset;
            const color = style.outlineColor;
            node.style.outlineColor = forced
              ? "Highlight"
              : custom
                ? "rgb(12, 34, 56)"
                : defaultColor;
            if (
              !node.matches(":focus-visible") ||
              style.outlineWidth !== "2px" ||
              style.outlineOffset !== offset ||
              color !== style.outlineColor
            ) {
              errors.push(
                `${name} custom=${custom}: ${color} ${style.outlineWidth} ${style.outlineOffset}`,
              );
            }
            node.style.removeProperty("outline-color");
          }
        }
        return errors;
      },
      { theme, forced },
    );
    expect(failures, theme).toEqual([]);
  }
});
