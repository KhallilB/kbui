import assert from "node:assert/strict";
import { expect, test } from "playwright/test";
import { storybookURL as origin } from "./urls.ts";

test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus || page.isClosed()) return;
  const state = await page.evaluate(() => {
    const doc = document.querySelector<HTMLIFrameElement>(
      "#storybook-preview-iframe",
    )?.contentDocument;
    const wrapper = doc?.querySelector(".sbdocs-wrapper");
    return {
      url: location.href,
      dark: matchMedia("(prefers-color-scheme: dark)").matches,
      toolbar: document.querySelector('[aria-label^="Color theme "]')?.getAttribute("aria-label"),
      manager: getComputedStyle(document.body).backgroundColor,
      theme: doc?.documentElement.dataset.theme,
      iframe: wrapper && getComputedStyle(wrapper).backgroundColor,
    };
  });
  await info.attach("Theme state", {
    body: JSON.stringify(state),
    contentType: "application/json",
  });
});
test.use({ colorScheme: "dark", reducedMotion: "reduce" });
test("curated navigation and synchronized themes", async ({ page }) => {
  test.setTimeout(120_000);
  const docs = page.frameLocator("#storybook-preview-iframe");
  const checkTheme = async (theme: "light" | "dark") => {
    console.log(`Checking ${theme}: ${page.url()}`);
    const background = theme === "dark" ? "rgb(23, 25, 29)" : "rgb(245, 246, 248)";
    await expect(page.locator("body")).toHaveCSS("background-color", background, {
      timeout: 15000,
    });
    await expect(docs.locator("html")).toHaveAttribute("data-theme", theme, { timeout: 15000 });
    await expect(docs.locator(".sbdocs-wrapper")).toHaveCSS("background-color", background, {
      timeout: 15000,
    });
  };
  const chooseTheme = async (name: "System" | "Light" | "Dark") => {
    await page.getByRole("button", { name: /^Color theme / }).click();
    await page.getByRole("option", { name, exact: true }).click();
    await expect(
      page.getByRole("button", { name: `Color theme ${name}`, exact: true }),
    ).toBeVisible();
  };

  await page.goto(`${origin}/?path=/docs/components-button--docs`);
  await docs.getByRole("heading", { name: "Button", exact: true }).waitFor();
  await checkTheme("dark");
  assert.equal(await page.locator("#components-button--motion-tokens").count(), 0);
  assert.equal(await docs.getByRole("heading", { name: "Motion Tokens" }).count(), 0);
  assert.equal(await docs.getByRole("heading", { name: "Primary", exact: true }).count(), 0);
  assert.equal(
    await page.getByRole("button", { name: "Open onboarding guide", exact: true }).count(),
    0,
  );

  await chooseTheme("Light");
  await checkTheme("light");
  await page.getByRole("link", { name: "Introduction", exact: true }).click();
  await docs.getByRole("navigation", { name: "Explore kbui" }).waitFor();
  await checkTheme("light");
  await chooseTheme("System");
  await checkTheme("dark");
  await page.emulateMedia({ colorScheme: "light" });
  await checkTheme("light");
  await chooseTheme("Dark");
  await checkTheme("dark");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.emulateMedia({ colorScheme: "light" });
  await checkTheme("dark");

  await page.goto(`${origin}/?path=/story/components-card--default&globals=theme:dark`);
  await docs.locator(".kb-card").waitFor();
  await docs.locator('html[data-theme="dark"]').waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${origin}/?path=/docs/introduction--docs&globals=theme:light`);
  await docs.getByRole("navigation", { name: "Explore kbui" }).waitFor();
  assert.equal(
    await docs.locator("html").evaluate((el) => el.scrollWidth > el.clientWidth + 1),
    false,
    "Mobile documentation must not overflow horizontally",
  );
  console.log(
    "Storybook verified: curated navigation, live QA links, matching docs/chrome, explicit and system theme changes.",
  );
});
