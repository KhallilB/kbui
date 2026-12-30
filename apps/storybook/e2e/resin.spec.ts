import { expect, type Page, test } from "playwright/test";
import { internalStorybookURL as origin } from "./urls.ts";

test.use({ viewport: { width: 640, height: 480 } });

async function open(page: Page, story: string, theme: string) {
  await page.goto(
    `${origin}/iframe.html?id=components-switch--${story}&viewMode=story&globals=previewTheme:${theme}`,
  );
  await page.waitForFunction((mode) => document.documentElement.dataset.theme === mode, theme);
  await page.getByRole("switch").waitFor({ state: "attached" });
}

/** Share of the knob face that differs visibly from the opposite end of the track. */
async function knobContrast(page: Page) {
  const clip = await page.locator(".kb-switch-track").boundingBox();
  const knob = await page.locator(".kb-switch-thumb").boundingBox();
  if (!clip || !knob) throw new Error("Missing switch track or knob");
  const image = (await page.screenshot({ clip, scale: "css" })).toString("base64");
  return page.evaluate(
    async ({ image, left, top, diameter }) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${image}`;
      await picture.decode();
      const canvas = document.createElement("canvas");
      canvas.width = picture.width;
      canvas.height = picture.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Missing 2D context");
      context.drawImage(picture, 0, 0);
      const pixels = context.getImageData(0, 0, picture.width, picture.height).data;
      let contrasting = 0;
      let total = 0;
      // Include the curved rim of outline-only knobs and exclude the track at the corners.
      const radius = diameter / 2;
      for (let y = 0; y < picture.height; y++) {
        for (let x = 0; x < picture.width; x++) {
          if (Math.hypot(x + 0.5 - left - radius, y + 0.5 - top - radius) > radius) continue;
          const face = (y * picture.width + x) * 4;
          const track = (y * picture.width + picture.width - 1 - x) * 4;
          if (
            [0, 1, 2].some(
              (channel) =>
                Math.abs((pixels[face + channel] ?? 0) - (pixels[track + channel] ?? 0)) > 12,
            )
          )
            contrasting++;
          total++;
        }
      }
      return contrasting / total;
    },
    { image, left: knob.x - clip.x, top: knob.y - clip.y, diameter: knob.width },
  );
}

const minimumContrastArea = 1 / 6;
const expectKnob = (page: Page) =>
  expect.poll(() => knobContrast(page)).toBeGreaterThan(minimumContrastArea);

async function expectKnobOnAndOff(page: Page) {
  const control = page.getByRole("switch");
  await expect(control).toBeChecked();
  await expectKnob(page);
  await control.click();
  await expect(control).not.toBeChecked();
  await page.mouse.move(0, 0);
  await expectKnob(page);
}

for (const theme of ["light", "dark"]) {
  test(`WebGL knob is visible on and off in ${theme}`, async ({ page }) => {
    await open(page, "checked", theme);
    await expect(page.locator(".kb-switch-thumb")).toHaveAttribute("data-kb-resin-mode", "webgl");
    await expectKnobOnAndOff(page);
  });

  test(`icons stay above the WebGL knob in ${theme}`, async ({ page }) => {
    await open(page, "with-icons", theme);
    await expect(page.getByRole("switch")).toBeChecked();
    const icon = page.locator(".kb-switch-on");
    const shot = async () => {
      const clip = await icon.boundingBox();
      if (!clip) throw new Error("Missing switch icon");
      return (await page.screenshot({ clip })).toString("base64");
    };
    let visible = "";
    const settled = async () => {
      const previous = visible;
      visible = await shot();
      return visible === previous;
    };
    await expect.poll(settled).toBe(true);
    await icon.evaluate((node) => {
      node.style.visibility = "hidden";
    });
    await expect.poll(shot).not.toBe(visible);
  });

  test(`knob falls back when its fieldset becomes disabled in ${theme}`, async ({ page }) => {
    await open(page, "checked", theme);
    const thumb = page.locator(".kb-switch-thumb");
    await page.locator(".kb-switch").evaluate((node) => {
      const fieldset = document.createElement("fieldset");
      node.replaceWith(fieldset);
      fieldset.append(node);
    });
    await expect(thumb).toHaveAttribute("data-kb-resin-mode", "webgl");
    // Let the move's own repaint finish, so only the disabled change can wake the compositor.
    await page.evaluate(async () => {
      for (let frame = 0; frame < 30; frame++) await new Promise(requestAnimationFrame);
    });
    await page.locator("fieldset").evaluate((node) => node.setAttribute("disabled", ""));
    // Assert before any screenshot: capturing one can wake the compositor.
    await expect(thumb).toHaveAttribute("data-kb-resin-mode", "css");
    await expectKnob(page);
  });

  test(`knob stays visible inside a positioned, painted layout in ${theme}`, async ({ page }) => {
    await open(page, "checked", theme);
    await page.locator(".kb-switch").evaluate((node) => {
      const layout = document.createElement("div");
      layout.style.position = "relative";
      const surface = document.createElement("div");
      surface.style.background = "var(--kb-color-surface)";
      node.replaceWith(layout);
      layout.append(surface);
      surface.append(node);
    });
    await expect(page.locator(".kb-switch-thumb")).toHaveAttribute("data-kb-resin-mode", "css");
    await expectKnobOnAndOff(page);
  });

  for (const [name, prepare] of [
    [
      "depth off",
      (page: Page) => page.locator("html").evaluate((n) => n.setAttribute("data-kb-depth", "off")),
    ],
    ["reduced motion", (page: Page) => page.emulateMedia({ reducedMotion: "reduce" })],
    ["forced colors", (page: Page) => page.emulateMedia({ forcedColors: "active" })],
  ] as const) {
    test(`flat knob is visible with ${name} in ${theme}`, async ({ page }) => {
      await open(page, "checked", theme);
      await prepare(page);
      if (name === "forced colors") {
        expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true);
      }
      await expect(page.locator(".kb-switch-thumb")).toHaveAttribute("data-kb-resin-mode", "css");
      await expectKnobOnAndOff(page);
      await page.locator(".kb-switch-thumb").evaluate((node) => {
        node.style.visibility = "hidden";
      });
      await expect.poll(() => knobContrast(page)).toBeLessThan(minimumContrastArea);
    });
  }
}
