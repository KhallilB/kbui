import { expect, test } from "playwright/test";
import { selectStories } from "./profiles.ts";
import { siteURL as origin } from "./urls.ts";

const cases = [
  ["components-badge--default", ".kb-badge", "flat"],
  ["components-button--secondary", ".kb-button", "flush"],
  ["components-button--primary", ".kb-button", "raised"],
  ["components-button--danger", ".kb-button", "raised"],
  ["components-button--disabled", ".kb-button", "disabled"],
  ["components-callout--default", ".kb-callout", "flat"],
  ["components-card--default", ".kb-card", "flat"],
  ["components-code--multiline", ".kb-code[data-block]", "recessed"],
  ["components-dialog--open", ".kb-dialog-popup", "surface"],
  ["layout-grid--default", ".kb-grid", "flat"],
  ["components-input--default", ".kb-input-control", "recessed"],
  ["components-menu--default", ".kb-menu", "surface"],
  ["components-panel--default", ".kb-panel", "flat"],
  ["components-progress--default", ".kb-progress-track", "recessed"],
  ["components-scrollarea--default", ".kb-scrollarea", "flat"],
  ["components-stat--default", ".kb-stat", "flat"],
  ["components-status--chip", '.kb-status[data-appearance="chip"]', "flat"],
  ["components-toolbar--default", ".kb-toolbar", "tray"],
  ["components-tooltip--on-hover", ".kb-tooltip", "surface"],
] as const;
const selected = selectStories(
  cases.map(([id, selector, role]) => ({ id, selector, role })),
  process.env.DEPTH_STORY,
);
test.use({ viewport: { width: 640, height: 800 }, reducedMotion: "reduce" });
for (const theme of ["light", "dark"]) {
  test(`material depth in ${theme}`, async ({ page }) => {
    let checked = 0;
    for (const { id, selector, role } of selected) {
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

  test("uses floating glass and keeps the title and focused actions in view", async ({ page }) => {
    await page.goto(
      `${origin}/storybook/iframe.html?id=components-confirmaction--default&viewMode=story&embed=true`,
    );
    const trigger = page.getByRole("button", { name: "Delete project" });
    await expect(trigger).toHaveAttribute("data-kb-surface", "raised");
    await expect(trigger).toHaveAttribute("data-kb-resin-mode", "webgl");
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Delete project?" });
    await expect(dialog).toHaveAttribute("data-kb-surface", "floating");
    await expect(dialog).toHaveCSS("backdrop-filter", "blur(12px)");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await expect(dialog.getByRole("button", { name: "Delete project" })).toHaveAttribute(
      "data-kb-resin-mode",
      "webgl",
    );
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

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test(`resizes the confirmation button on pending and retry with ${reducedMotion} motion`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await page.goto(
        `${origin}/storybook/iframe.html?id=components-confirmaction--failure-and-retry&viewMode=story&embed=true`,
      );
      await page.getByRole("button", { name: "Delete project" }).click();
      const dialog = page.getByRole("dialog", { name: "Delete project?" });
      const action = dialog.getByRole("button", { name: "Delete project" });
      await action.evaluate((button) => {
        const panel = button.closest("[role=dialog]");
        if (!panel) throw new Error("Missing confirmation panel");
        const observer = new MutationObserver(() => {
          const phase = panel.getAttribute("aria-busy") === "true" ? "pending" : "retry";
          const resize = button.getAnimations().some((animation) => {
            const effect = animation.effect;
            return (
              effect instanceof KeyframeEffect &&
              effect.getKeyframes().some((frame) => "inlineSize" in frame)
            );
          });
          button.setAttribute(`data-test-${phase}-resize`, String(resize));
          if (phase === "retry") observer.disconnect();
        });
        observer.observe(panel, { attributeFilter: ["aria-busy"] });
      });
      await action.click();
      await expect(dialog.getByRole("alert")).toBeVisible();
      const expected = String(reducedMotion === "no-preference");
      await expect(action).toHaveAttribute("data-test-pending-resize", expected);
      await expect(action).toHaveAttribute("data-test-retry-resize", expected);
    });
  }

  for (const theme of ["light", "dark"]) {
    test(`shows component-colored keyboard focus outside the cap in ${theme}`, async ({ page }) => {
      await page.goto(
        `${origin}/storybook/iframe.html?id=components-confirmaction--default&viewMode=story&globals=previewTheme:${theme}&embed=true`,
      );
      const trigger = page
        .locator("#storybook-root")
        .getByRole("button", { name: "Delete project" });
      await expect(trigger).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveCSS("outline-offset", "2px");
      const triggerColor = await trigger.evaluate((node) => getComputedStyle(node).backgroundColor);
      await expect(trigger).toHaveCSS("outline-color", triggerColor);
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Delete project?" });
      const cancel = dialog.getByRole("button", { name: "Cancel" });
      await expect(cancel).toBeFocused();
      await expect(cancel).toHaveCSS("outline-style", "solid");
      const cancelColor = await cancel.evaluate((node) => getComputedStyle(node).color);
      await expect(cancel).toHaveCSS("outline-color", cancelColor);
      await page.keyboard.press("Tab");
      const action = dialog.getByRole("button", { name: "Delete project" });
      await expect(action).toBeFocused();
      await expect(action).toHaveCSS("outline-offset", "2px");
      const dangerColor = await action.evaluate((node) => getComputedStyle(node).backgroundColor);
      await expect(action).toHaveCSS("outline-color", dangerColor);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  }

  test("keeps copy close and actions visible on a narrow screen with reduced motion", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 480 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(
      `${origin}/storybook/iframe.html?id=components-confirmaction--default&viewMode=story&globals=previewTheme:dark`,
    );
    await page.getByRole("button", { name: "Delete project" }).click();

    const dialog = page.getByRole("dialog", { name: "Delete project?" });
    await expect(dialog).toHaveCSS("backdrop-filter", "none");
    await expect(dialog).toHaveCSS("transition-duration", "0s");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await expect(dialog.getByRole("button", { name: "Delete project" })).toBeInViewport();
    const spacing = await dialog.evaluate((node) => {
      const description = node.querySelector(".kb-dialog-description")?.getBoundingClientRect();
      const details = node.querySelector(".kb-confirmaction-details")?.getBoundingClientRect();
      const actions = node.querySelector(".kb-dialog-actions")?.getBoundingClientRect();
      if (!description || !details || !actions) throw new Error("Missing confirmation content");
      return {
        copy: Math.round(details.top - description.bottom),
        actions: Math.round(actions.top - details.bottom),
        horizontalOverflow: node.scrollWidth - node.clientWidth,
      };
    });
    expect(spacing).toEqual({ copy: 8, actions: 16, horizontalOverflow: 0 });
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

test.describe("accented trigger cap", () => {
  test.use({ reducedMotion: "no-preference" });

  const accents = [
    ["components-togglebutton--controlled", "Pin activity", "togglebutton"],
    ["components-filterchip--selected", "Assigned to me", "filterchip"],
  ] as const;

  for (const theme of ["light", "dark"]) {
    for (const [story, name, component] of accents) {
      test(`${component} keeps its ${theme} fill and moves its cap together`, async ({ page }) => {
        await page.addInitScript(() => {
          const context = WebGLRenderingContext.prototype;
          const getUniformLocation = context.getUniformLocation;
          const uniform3fv = context.uniform3fv;
          const coreLocations = new WeakSet<WebGLUniformLocation>();
          Object.defineProperty(window, "resinCore", { value: [] });
          context.getUniformLocation = function (program, name) {
            const location = getUniformLocation.call(this, program, name);
            if (location && name === "u_core") coreLocations.add(location);
            return location;
          };
          context.uniform3fv = function (location, values) {
            if (location && coreLocations.has(location)) {
              const core = (window as Window & { resinCore?: number[] }).resinCore;
              core?.splice(
                0,
                core.length,
                ...Array.from(values, (value) => Math.round(value * 255)),
              );
            }
            uniform3fv.call(this, location, values);
          };
        });
        await page.goto(
          `${origin}/storybook/iframe.html?id=${story}&viewMode=story&globals=previewTheme:${theme}`,
        );
        const button = page.getByRole("button", { name, pressed: true, exact: true });
        const label = button.locator(`.kb-${component}-label`);
        const indicator = button.locator(`.kb-${component}-indicator`);
        await expect(button).toHaveAttribute("data-kb-resin-mode", "webgl");
        await expect
          .poll(() => label.evaluate((node) => getComputedStyle(node).transform))
          .not.toBe("none");
        const capTransform = await label.evaluate((node) => getComputedStyle(node).transform);
        await expect(indicator).toHaveCSS("transform", capTransform);
        const renderedCore = await page.evaluate(
          () => (window as Window & { resinCore?: number[] }).resinCore ?? [],
        );

        await page.locator(".component-preview-content").evaluate((node: HTMLElement) => {
          node.style.isolation = "isolate";
        });
        await expect(button).toHaveAttribute("data-kb-resin-mode", "css");
        expect(renderedCore).toHaveLength(3);
        await expect
          .poll(() =>
            button.evaluate((node) => {
              const canvas = document.createElement("canvas");
              canvas.width = 1;
              canvas.height = 1;
              const pixel = canvas.getContext("2d", { willReadFrequently: true });
              if (!pixel) throw new Error("Missing CSS color probe");
              pixel.fillStyle = getComputedStyle(node).backgroundColor;
              pixel.fillRect(0, 0, 1, 1);
              return Array.from(pixel.getImageData(0, 0, 1, 1).data);
            }),
          )
          .toEqual([...renderedCore, 255]);

        const restingLift = await label.evaluate((node) => getComputedStyle(node).translate);
        expect(restingLift).not.toBe("none");
        const restingHitBox = await button.boundingBox();
        await button.hover();
        await expect
          .poll(() => label.evaluate((node) => getComputedStyle(node).translate))
          .not.toBe(restingLift);
        await expect.poll(() => button.boundingBox()).toEqual(restingHitBox);
        await expect
          .poll(() =>
            button.evaluate((node, component) => {
              const label = node.querySelector(`.kb-${component}-label`);
              const indicator = node.querySelector(`.kb-${component}-indicator`);
              return (
                label &&
                indicator &&
                getComputedStyle(label).translate === getComputedStyle(indicator).translate
              );
            }, component),
          )
          .toBe(true);
      });
    }
  }
});

test.describe("CSS renderer", () => {
  test.use({ reducedMotion: "no-preference" });

  test("checkbox label presses move only the mark", async ({ page }) => {
    await page.goto(
      `${origin}/storybook/iframe.html?id=components-checkbox--custom-indicator&viewMode=story`,
    );
    const input = page.getByRole("checkbox");
    const mark = page.locator(".kb-checkbox-mark");
    const label = page.locator(".kb-checkbox-label");
    await expect(input).toBeChecked();
    await expect(mark).not.toHaveCSS("box-shadow", "none");
    await expect(mark).not.toHaveCSS("background-image", "none");
    const top = () => mark.evaluate((node) => node.getBoundingClientRect().top);
    const rest = await top();
    const hit = await input.boundingBox();
    await label.hover();
    await expect.poll(top).toBeLessThan(rest);
    await page.mouse.down();
    await expect.poll(top).toBeGreaterThan(rest);
    await page.mouse.up();
    await expect(input).not.toBeChecked();
    expect(await input.boundingBox()).toEqual(hit);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(top).toBe(rest);
    await page.emulateMedia({ forcedColors: "active" });
    await expect(mark).toBeHidden();
    await expect(input).toHaveCSS("opacity", "1");
  });

  test("linked stepper caps move inside a fixed hit area", async ({ page }) => {
    await page.goto(
      `${origin}/storybook/iframe.html?id=components-stepper--default&viewMode=story`,
    );
    const link = page.getByRole("link", { name: /Account/ });
    const cap = link.locator(".kb-stepper-indicator");
    const seat = page.locator('[data-state="upcoming"] .kb-stepper-indicator').first();
    await expect(cap).not.toHaveCSS("box-shadow", "none");
    await expect(seat).toHaveCSS("border-top-style", "solid");
    const top = () => cap.evaluate((node) => node.getBoundingClientRect().top);
    const rest = await top();
    const hit = await link.boundingBox();
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await expect(link).toHaveCSS("outline-style", "solid");
    await link.hover();
    await expect.poll(top).toBeLessThan(rest);
    await page.mouse.down();
    await expect.poll(top).toBeGreaterThan(rest);
    expect(await link.boundingBox()).toEqual(hit);
    await page.mouse.move(0, 0);
    await page.mouse.up();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await link.hover();
    await expect.poll(top).toBe(rest);
    await page.emulateMedia({ forcedColors: "active" });
    await expect(seat).toHaveCSS("border-top-style", "dashed");
    await expect(cap).toHaveCSS("border-top-style", "solid");
  });

  test("stepper tracks fill from the reading side", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const story of ["default", "right-to-left"]) {
      await page.goto(
        `${origin}/storybook/iframe.html?id=components-stepper--${story}&viewMode=story`,
      );
      const item = page.locator(".kb-stepper-item").first();
      await item.waitFor();
      const { gap, width } = await item.evaluate((node, rtl) => {
        const fill = getComputedStyle(node, "::after");
        const cap = (
          node.querySelector(".kb-stepper-indicator") as Element
        ).getBoundingClientRect();
        const start = node.getBoundingClientRect().left + Number.parseFloat(fill.left);
        const length = Number.parseFloat(fill.width);
        return { width: length, gap: rtl ? cap.left - (start + length) : start - cap.right };
      }, story === "right-to-left");
      // A row's track is far wider than a column's.
      expect(width).toBeGreaterThan(40);
      expect(gap).toBeCloseTo(0, 0);
    }
  });

  test("retains depth and cap travel without allocating WebGL", async ({ page }) => {
    await page.route("**/storybook/iframe.html?*", async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace("<html", '<html data-kb-renderer="css"');
      await route.fulfill({ response, body });
    });
    await page.addInitScript(() => {
      const canvas = HTMLCanvasElement.prototype;
      canvas.getContext = new Proxy(canvas.getContext, {
        apply(target, self, args) {
          if (/webgl/.test(args[0])) document.documentElement.dataset.requestedWebgl = "true";
          return Reflect.apply(target, self, args);
        },
      });
    });
    await page.goto(`${origin}/storybook/iframe.html?id=components-button--primary&viewMode=story`);
    const button = page.getByRole("button", { name: "Save changes" });
    const label = button.locator(".kb-button-label");
    await expect(button).toHaveAttribute("data-kb-resin-mode", "css");
    await expect(button).not.toHaveCSS("box-shadow", "none");
    await expect(label).not.toHaveCSS("transition-duration", "0s");
    const top = () => label.evaluate((node) => node.getBoundingClientRect().top);
    const rest = await top();
    await button.hover();
    await expect.poll(top).toBeLessThan(rest);
    await page.mouse.down();
    await expect.poll(top).toBeGreaterThan(rest);
    await page.mouse.up();
    await expect(page.locator("[data-kb-resin-compositor]")).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-requested-webgl", "true");
    await button.evaluate((node) => node.setAttribute("data-kb-renderer", "auto"));
    await expect(button).toHaveAttribute("data-kb-resin-mode", "webgl");
  });
});
