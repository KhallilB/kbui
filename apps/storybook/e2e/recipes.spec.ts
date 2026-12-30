import assert from "node:assert/strict";
import { test } from "playwright/test";
import { loadRecipes } from "../catalog/recipes.ts";
import { siteURL } from "./urls.ts";

const origin = process.env.RECIPE_SITE_URL ?? siteURL;

const recipes = loadRecipes();
for (const width of [320, 768, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`${width}px ${theme}`, () => {
      test.use({
        viewport: { width, height: 900 },
        colorScheme: theme,
        actionTimeout: 15_000,
        navigationTimeout: 15_000,
      });
      test("demo discovery and previews", async ({ page }) => {
        let checks = 0;
        await page.goto(`${origin}/recipes/?theme=${theme}`);
        await page.getByRole("heading", { level: 1, name: "Demos", exact: true }).waitFor();
        const directory = await page.locator("html").evaluate((element) => ({
          scroll: element.scrollWidth,
          width: element.clientWidth,
        }));
        assert.ok(
          directory.scroll <= directory.width + 1,
          `${width}px ${theme} directory: ${JSON.stringify(directory)}`,
        );
        for (const recipe of recipes) {
          await page.goto(`${origin}/recipes/?recipe=${recipe.id}&theme=${theme}`);
          await page.getByRole("heading", { level: 1, name: recipe.name, exact: true }).waitFor();
          const preview = page.frameLocator("iframe[data-current='true']");
          await preview.locator("#storybook-root > *").first().waitFor();
          assert.equal(await preview.locator(".sb-errordisplay").isVisible(), false);
          await preview.locator(`html[data-theme='${theme}']`).waitFor();
          if (width === 1280 && theme === "light")
            assert.equal(
              await page.getByRole("link", { name: "View source on GitHub" }).getAttribute("href"),
              `https://github.com/KhallilB/kbui/blob/main/${recipe.files[0]}`,
            );
          assert.equal(
            await page
              .locator("html")
              .evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
            true,
          );
          assert.equal(
            await preview
              .locator("body")
              .evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
            true,
          );
          checks++;
          console.log(`PASS ${width}px ${theme}: ${recipe.name}`);
        }
        console.log(`Recipes verified: ${checks} ${width}px ${theme} contexts.`);
      });
    });
  }
}
test.describe("navigation", () => {
  test.use({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  test("demo navigation, documentation and retained drafts", async ({ page }) => {
    let checks = 0;
    page.on("pageerror", (error) => console.error(`Recipe page error: ${error.message}`));
    await page.goto(`${origin}/recipes/`);
    await page
      .getByRole("list", { name: "Available demos" })
      .getByRole("link", { name: "ListDetail", exact: true })
      .click();
    await page.getByRole("heading", { name: "ListDetail", level: 1 }).waitFor();
    await page.getByRole("link", { name: "Empty Queue", exact: true }).click();
    assert.equal(new URL(page.url()).searchParams.get("state"), "recipes-listdetail--empty-queue");
    await page.reload();
    await page
      .frameLocator("iframe[data-current='true']")
      .getByRole("heading", { name: "No requests yet" })
      .waitFor()
      .catch(async (error: unknown) => {
        const frames = await Promise.all(
          page.frames().map(async (frame) => ({
            url: frame.url(),
            text: await frame
              .locator("body")
              .innerText({ timeout: 1000 })
              .then((text) => text.slice(0, 600))
              .catch(() => "<unavailable>"),
          })),
        );
        console.error("Recipe refresh failed", { url: page.url(), frames });
        throw error;
      });
    await page.goBack();
    assert.equal(new URL(page.url()).searchParams.get("state"), null);
    await page.goForward();
    assert.equal(new URL(page.url()).searchParams.get("state"), "recipes-listdetail--empty-queue");
    await page.goto(`${origin}/recipes/?recipe=listdetail&state=missing`);
    await page.getByRole("status").filter({ hasText: "That example is unavailable" }).waitFor();
    await page.goto(`${origin}/recipes/?recipe=missing`);
    await page.getByRole("heading", { name: "Demo unavailable" }).waitFor();
    for (const id of ["pageheader", "formsection"]) {
      await page.goto(`${origin}/recipes/?recipe=${id}&theme=dark#usage`);
      await page.waitForURL(
        (url) => url.pathname === "/components/" && url.searchParams.get("component") === id,
      );
      assert.equal(new URL(page.url()).searchParams.get("theme"), "dark");
      assert.equal(new URL(page.url()).hash, "#usage");
    }
    for (const recipe of recipes) {
      await page.goto(`${origin}/storybook/?path=/docs/${recipe.docsId}`);
      const docs = page.frameLocator("#storybook-preview-iframe");
      await docs.getByRole("heading", { level: 1, name: `${recipe.name} demo` }).waitFor();
      await docs.getByRole("heading", { name: "Runnable examples", exact: true }).waitFor();
      assert.equal(await docs.getByRole("heading", { name: "Copy the source" }).count(), 0);
      checks++;
    }
    await page.goto(`${origin}/recipes/?recipe=listdetail&theme=light`);
    const preview = page.frameLocator("iframe[data-current='true']");
    const name = preview.getByRole("searchbox", { name: "Search requests" });
    await name.fill("Retained draft");
    await page.getByRole("switch", { name: "Dark mode" }).check();
    await preview.locator("html[data-theme='dark']").waitFor();
    assert.equal(await name.inputValue(), "Retained draft");
    if (recipes.some((recipe) => recipe.id === "listdetail")) {
      await page.goto(
        `${origin}/storybook/iframe.html?id=recipes-listdetail--request-queue&viewMode=story&request=REQ-1043`,
      );
      await page
        .getByRole("heading", { name: "Replace loading dock scanner", exact: true })
        .waitFor();
      await page.reload();
      await page
        .getByRole("heading", { name: "Replace loading dock scanner", exact: true })
        .waitFor();
      assert.equal(new URL(page.url()).searchParams.get("request"), "REQ-1043");
      await page.getByRole("button", { name: "Back to requests" }).click();
      await page.getByRole("button", { name: /REQ-1042.*Warehouse access/ }).click();
      await page.getByRole("heading", { name: "Warehouse access", exact: true }).waitFor();
      await page.goBack();
      await page.getByRole("heading", { name: "Choose a request" }).waitFor();
      await page.goForward();
      await page.getByRole("heading", { name: "Warehouse access", exact: true }).waitFor();
      checks++;
    }
    console.log(`Recipe navigation verified: ${checks} contexts.`);
  });
});
