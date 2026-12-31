import assert from "node:assert/strict";
import { expect, test } from "playwright/test";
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
for (const [width, theme] of [
  [320, "dark"],
  [1280, "light"],
] as const) {
  test.describe(`review reading at ${width}px in ${theme}`, () => {
    test.use({ viewport: { width, height: 900 }, colorScheme: theme });
    test("opens and uses the public preview with a keyboard", async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", {
          get() {
            throw new DOMException("Clipboard access denied for this test", "NotAllowedError");
          },
        });
      });
      await page.goto(`${origin}/recipes/?recipe=inbox&theme=${theme}`);
      await page.getByRole("link", { name: "Review Reading", exact: true }).press("Enter");
      await expect(page).toHaveURL(/state=recipes-inbox--review-reading/);
      const activeFrame = page.frameLocator("iframe[data-current='true']");
      await expect(activeFrame.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(activeFrame.getByRole("heading", { name: "Review a reading" })).toBeVisible();
      const requests: string[] = [];
      await page.route("**/*", (route) => {
        const request = route.request();
        if (!["fetch", "xhr"].includes(request.resourceType())) return route.continue();
        requests.push(request.url());
        return route.abort();
      });
      await activeFrame.getByRole("button", { name: "Ask about this reading" }).press("Enter");
      const question = activeFrame.getByRole("textbox", { name: "Question" });
      await expect(question).toBeFocused();
      const share =
        "This demo receives your question and Bearing temperature · Revision 1. Everything stays on this page.";
      await expect.soft(question).toHaveAccessibleDescription(share, { timeout: 1500 });
      await expect
        .soft(activeFrame.getByText(share, { exact: true }))
        .toBeVisible({ timeout: 1500 });
      await question.press("End");
      await page.keyboard.type(" Explain this result.");
      await page.keyboard.press("Tab");
      await expect(activeFrame.getByRole("button", { name: "Send question" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(activeFrame.getByRole("article", { name: "Question sent" })).toHaveText(
        /Explain this result\./,
      );
      for (let index = 0; index < 5; index++) await page.keyboard.press("Tab");
      await expect(activeFrame.getByRole("button", { name: "Resolve latest reply" })).toBeFocused();
      await page.keyboard.press("Enter");
      const inspect = activeFrame.getByRole("button", { name: "Inspect bearing temperature" });
      await expect.soft(inspect, "Resolving the reply focuses Inspect").toBeFocused();
      await inspect.press("Enter");
      await expect(
        activeFrame.getByRole("heading", { name: "Bearing temperature source" }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(activeFrame.getByRole("button", { name: "Back to conversation" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(inspect).toBeFocused();

      const ask = activeFrame.getByRole("button", { name: "Ask about this reading" });
      await ask.press("Enter");
      await question.press("End");
      await page.keyboard.type(" Discard this follow-up.");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect(activeFrame.getByRole("button", { name: "Cancel question" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect.soft(inspect, "Canceling a draft preserves the completed reply").toBeVisible();
      await expect(ask).toBeFocused();

      await page.keyboard.press("Enter");
      await activeFrame.getByRole("button", { name: "Send question" }).press("Enter");
      await ask.press("Enter");
      await question.press("End");
      await page.keyboard.type(" Keep this follow-up.");
      for (let index = 0; index < 3; index++) await page.keyboard.press("Tab");
      await expect(activeFrame.getByRole("button", { name: "Cancel reply" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect
        .soft(question, "Canceling a pending reply returns focus to the draft")
        .toBeFocused();
      await expect(question).toHaveValue(/Keep this follow-up\./);
      await activeFrame.getByRole("button", { name: "Cancel question" }).press("Enter");
      await activeFrame.getByRole("button", { name: "Review choice" }).press("Enter");
      await activeFrame.getByRole("radio", { name: "Request a recheck" }).press("Space");
      await page.keyboard.press("Tab");
      const save = activeFrame.getByRole("button", { name: "Save choice" });
      await expect(save).toBeFocused();
      await page.keyboard.press("Enter");
      await expect.soft(save, "Saving keeps focus on Save choice while pending").toBeFocused();
      await activeFrame.getByRole("button", { name: "Acknowledge save" }).press("Enter");
      const result = activeFrame.getByRole("status").filter({ hasText: "Saved for this session" });
      await expect(result).toContainText("Request a recheck");
      await expect.soft(result, "Acknowledging a save focuses the saved choice").toBeFocused();
      await activeFrame.getByRole("button", { name: "Pump vibration", exact: true }).press("Enter");
      await activeFrame.getByRole("button", { name: "Switch to revision 2" }).press("Enter");
      await ask.press("Enter");
      await expect
        .soft(question)
        .toHaveAccessibleDescription(
          "This demo receives your question and Pump vibration · Revision 2. Everything stays on this page.",
          { timeout: 1500 },
        );
      expect(requests).toEqual([]);
      expect(
        await activeFrame
          .locator("body")
          .evaluate((body) => body.scrollWidth <= body.clientWidth + 1),
      ).toBe(true);
    });
  });
}
test.describe("review reading context and save", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`${origin}/recipes/?recipe=inbox&state=recipes-inbox--review-reading`);
  });

  test("discards stale replies and drafts and reports a removed source", async ({ page }) => {
    const preview = page.frameLocator("iframe[data-current='true']");
    const button = (name: string) => preview.getByRole("button", { name, exact: true });
    const press = (name: string) => button(name).press("Enter");
    const question = preview.getByRole("textbox", { name: "Question" });
    const sent = preview.getByRole("article", { name: "Question sent" });
    const reply = preview.getByRole("article", { name: "Reply" });

    await press("Ask about this reading");
    await expect(question).toBeFocused();
    await expect(question).toHaveValue("What does the bearing temperature show?");
    await question.press("ControlOrMeta+a");
    await page.keyboard.type("What does the bearing temperature show on the test stand?");
    await page.keyboard.press("Tab");
    await expect(button("Send question")).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(sent).toHaveCount(1);
    await expect(sent).toBeFocused();
    await expect(sent).toHaveText("What does the bearing temperature show on the test stand?");

    await press("Pump vibration");
    await expect(sent).toHaveCount(0);
    await press("Ask about this reading");
    await expect(question).toHaveValue("What does the pump vibration show?");
    await press("Send question");
    await press("Resolve latest reply");
    await expect(reply).toContainText("3.2 mm/s");
    await press("Resolve earlier reply");
    await expect(button("Resolve latest reply")).toHaveAttribute("aria-disabled", "true");
    await expect(reply).toContainText("3.2 mm/s");
    await expect(preview.getByText(/72 °C/)).toHaveCount(0);
    await expect(preview.getByRole("button", { name: /inspect.*bearing/i })).toHaveCount(0);

    await press("Inspect pump vibration");
    await expect(preview.getByRole("heading", { name: "Pump vibration source" })).toBeFocused();
    await expect(preview.getByText("3.2 mm/s", { exact: true })).toBeVisible();
    await press("Back to conversation");
    await expect(button("Inspect pump vibration")).toBeFocused();
    await press("Remove selected source");
    await press("Inspect pump vibration");
    await expect(preview.getByRole("heading", { name: "Source unavailable" })).toBeFocused();
    await expect(preview.getByText("3.2 mm/s", { exact: true })).toHaveCount(0);
    await press("Back to conversation");

    await press("Ask about this reading");
    await press("Send question");
    await press("Ask about this reading");
    await question.press("End");
    await page.keyboard.type(" cancelled draft");
    await press("Cancel reply");
    await press("Cancel question");
    await expect(button("Ask about this reading")).toBeFocused();
    await press("Resolve latest reply");
    await expect(reply).toHaveCount(0);
    await press("Ask about this reading");
    await expect(question).toHaveValue("What does the pump vibration show?");
    await press("Send question");
    await press("Ask about this reading");
    await question.press("End");
    await page.keyboard.type(" old revision draft");
    await press("Switch to revision 2");
    await press("Resolve latest reply");
    await expect(sent).toHaveCount(0);
    await expect(reply).toHaveCount(0);
    await expect(button("Inspect pump vibration")).toHaveCount(0);
    await press("Ask about this reading");
    await expect(question).toHaveValue("What does the pump vibration show?");
  });

  test("retries a failed save after reopening and waits for acknowledgement", async ({ page }) => {
    const preview = page.frameLocator("iframe[data-current='true']");
    const button = (name: string) => preview.getByRole("button", { name, exact: true });
    const saved = preview.getByText("Saved for this session", { exact: true });
    const failed = preview.getByRole("status").filter({ hasText: "Choice was not saved" });
    await button("Review choice").press("Enter");
    await preview.getByRole("radio", { name: "Request a recheck" }).press("Space");
    await button("Save choice").press("Enter");
    await expect(saved).toHaveCount(0);
    await button("Fail save").press("Enter");
    await expect(failed).toBeFocused();
    await expect(saved).toHaveCount(0);
    await button("Review choice").press("Enter");
    await button("Review choice").press("Enter");
    await expect(failed).toBeVisible();
    await button("Save choice").press("Enter");
    await expect(saved).toHaveCount(0);
    await button("Acknowledge save").press("Enter");
    await expect(saved).toBeVisible();
    await expect(preview.getByRole("status")).toContainText("Request a recheck");
  });
});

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
