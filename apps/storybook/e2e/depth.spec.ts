import { expect, test } from "playwright/test";
import { siteURL as origin } from "./urls.ts";

const cases = [
  ["components-badge--default", ".kb-badge", "inlay"],
  ["components-button--secondary", ".kb-button", "flush"],
  ["components-button--primary", ".kb-button", "raised"],
  ["components-button--danger", ".kb-button", "raised"],
  ["components-button--disabled", ".kb-button", "disabled"],
  ["components-callout--default", ".kb-callout", "inlay"],
  ["components-card--default", ".kb-card", "surface"],
  ["components-dialog--open", ".kb-dialog-popup", "surface"],
  ["layout-grid--default", ".kb-grid", "flat"],
  ["components-input--default", ".kb-input-control", "recessed"],
  ["components-menu--default", ".kb-menu", "surface"],
  ["components-panel--default", ".kb-panel-plate", "surface"],
  ["components-progress--default", ".kb-progress-track", "recessed"],
  ["components-scrollarea--default", ".kb-scrollarea", "recessed"],
  ["components-stat--default", ".kb-stat", "flat"],
  ["components-status--chip", '.kb-status[data-appearance="chip"]', "inlay"],
  ["components-toolbar--default", ".kb-toolbar", "tray"],
  ["components-tooltip--on-hover", ".kb-tooltip", "surface"],
] as const;
test.use({ viewport: { width: 640, height: 800 }, reducedMotion: "reduce" });
for (const theme of ["light", "dark"]) {
  test(`material depth in ${theme}`, async ({ page }) => {
    let checked = 0;
    for (const [id, selector, role] of cases) {
      if (process.env.DEPTH_STORY && process.env.DEPTH_STORY !== id) continue;
      await page.goto(
        `${origin}/storybook/iframe.html?id=${id}&viewMode=story&globals=previewTheme:${theme}&embed=true`,
      );
      await page.locator('#storybook-root > *, [role="dialog"]').first().waitFor();
      await page.waitForFunction((mode) => document.documentElement.dataset.theme === mode, theme);
      if (id === "components-menu--default")
        await page.getByRole("button", { name: "Actions", exact: true }).click();
      if (id === "components-tooltip--on-hover")
        await page.getByRole("button", { name: "Stop", exact: true }).hover();
      const element = page.locator(selector).first();
      await element.waitFor({ state: "visible" });
      const style = await element.evaluate((node) => {
        const own = getComputedStyle(node);
        return {
          shadow: own.boxShadow,
          face: own.backgroundImage,
          color: own.backgroundColor,
          canvas: getComputedStyle(document.documentElement).backgroundColor,
        };
      });
      const fail = (message: string) => {
        throw new Error(`${id} ${theme}: ${message}`);
      };
      if (role === "raised" || role === "flush" || role === "tray") {
        await expect(element).toHaveAttribute(
          "data-kb-surface",
          role === "tray" ? "recessed" : role,
        );
        if (role !== "tray") await expect(element).toHaveAttribute("data-kb-resin-mode", "css");
        if (style.color === "rgba(0, 0, 0, 0)") fail("static surface lost its fill");
        if (role === "raised" && style.face === "none")
          fail("raised action lost its face gradient");
      } else if (role === "flat" || role === "disabled") {
        if (style.shadow !== "none" || style.face !== "none")
          fail("intentionally flat state acquired depth");
      } else {
        if (style.shadow === "none" || !style.shadow.includes("inset"))
          fail("missing material edge light or inset shading");
        if (role === "recessed" && style.face === "none") fail("missing face gradient");
        if (role === "surface" && theme === "dark" && style.color === style.canvas)
          fail("elevated plane merges with dark canvas");
      }
      checked++;
    }
    console.log(`Depth contracts verified: ${checked} ${theme} cases.`);
  });
}

test.describe("confirmation overlay", () => {
  test.use({ reducedMotion: "no-preference" });

  test("keeps the title and focused actions in view when it opens", async ({ page }) => {
    await page.goto(
      `${origin}/storybook/iframe.html?id=components-confirmaction--default&viewMode=story`,
    );
    const trigger = page.getByRole("button", { name: "Delete project" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Delete project?" });
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await expect(dialog.getByRole("heading")).toBeInViewport();
    await expect(dialog.getByRole("heading")).toHaveText("Delete project?");
    await expect
      .poll(() =>
        dialog.evaluate((node) => ({
          scrollX: node.scrollWidth - node.clientWidth,
          scrollY: node.scrollHeight - node.clientHeight,
          scrollTop: node.scrollTop,
        })),
      )
      .toEqual({ scrollX: 0, scrollY: 0, scrollTop: 0 });
  });
});

test.describe("raised touch release", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 740 } });

  test("activates once after returning and cancels release outside", async ({ page, context }) => {
    await page.goto(`${origin}/storybook/iframe.html?id=components-button--primary&viewMode=story`);
    const button = page.getByRole("button", { name: "Save changes" });
    await expect(button).toBeVisible();
    await button.evaluate((node) => {
      node.dataset.activations = "0";
      node.addEventListener("click", () => {
        node.dataset.activations = String(Number(node.dataset.activations) + 1);
      });
    });
    const bounds = await button.boundingBox();
    if (!bounds) throw new Error("Missing touch target");
    const inside = {
      x: Math.round(bounds.x + bounds.width - 3),
      y: Math.round(bounds.y + bounds.height / 2),
    };
    const outside = { ...inside, x: inside.x + 27 };
    const cdp = await context.newCDPSession(page);
    const start = () =>
      cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [inside] });
    const move = (point: typeof inside) =>
      cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point] });
    const end = () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

    await start();
    await move(outside);
    await end();
    await expect(button).toHaveAttribute("data-activations", "0");

    await start();
    await move(outside);
    await move(inside);
    await end();
    await expect(button).toHaveAttribute("data-activations", "1");

    await page.touchscreen.tap(inside.x, inside.y);
    await expect(button).toHaveAttribute("data-activations", "2");
  });
});

test.describe("raised ripple overflow", () => {
  test.use({ reducedMotion: "no-preference" });

  for (const side of ["left", "right", "top", "bottom"] as const) {
    test(`spills over the ${side} edge nearest the press`, async ({ page }) => {
      await page.clock.install();
      await page.goto(
        `${origin}/storybook/iframe.html?id=components-button--primary&viewMode=story`,
      );
      const button = page.getByRole("button", { name: "Save changes" });
      await expect(button).toHaveAttribute("data-kb-resin-mode", "webgl");
      const bounds = await button.boundingBox();
      if (!bounds) throw new Error("Missing ripple target");
      const { x, y, width, height } = bounds;
      const centerX = x + width / 2;
      const centerY = y + height / 2;
      const press = (
        {
          left: [x + 4, centerY],
          right: [x + width - 4, centerY],
          top: [centerX, y + 4],
          bottom: [centerX, y + height - 4],
        } as const
      )[side];
      const outside = {
        left: [x - 11, centerY],
        right: [x + width + 11, centerY],
        top: [centerX, y - 11],
        bottom: [centerX, y + height + 11],
      } as const;
      const opposite = { left: "right", right: "left", top: "bottom", bottom: "top" } as const;
      const canvas = page.locator('canvas[data-kb-resin-compositor="base"]');
      function sampleAlpha(point: readonly [number, number]) {
        return canvas.evaluate((node: HTMLCanvasElement, [px, py]) => {
          const context = node.getContext("2d");
          if (!context) throw new Error("Missing compositor canvas context");
          const dx = Math.round(px * (node.width / window.innerWidth));
          const dy = Math.round(py * (node.height / window.innerHeight));
          const { data } = context.getImageData(dx - 1, dy - 1, 3, 3);
          let alpha = 0;
          for (let i = 3; i < data.length; i += 4) alpha = Math.max(alpha, data[i] ?? 0);
          return alpha;
        }, point);
      }
      expect(await sampleAlpha(outside[side])).toBe(0);

      const pointer = {
        clientX: press[0],
        clientY: press[1],
        pointerType: "mouse",
        pointerId: 1,
        isPrimary: true,
      };
      await page.clock.pauseAt(new Date(Date.now() + 1000));
      await button.dispatchEvent("pointerdown", pointer);
      await button.dispatchEvent("pointerup", pointer);
      let nearAlpha = 0;
      let farAlpha = 0;
      for (let i = 0; i < 6; i++) {
        await page.clock.runFor(16);
        nearAlpha = Math.max(nearAlpha, await sampleAlpha(outside[side]));
        farAlpha = Math.max(farAlpha, await sampleAlpha(outside[opposite[side]]));
      }
      expect(nearAlpha - farAlpha).toBeGreaterThan(5);
    });
  }
});
