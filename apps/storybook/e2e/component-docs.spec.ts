import assert from "node:assert/strict";
import { type FrameLocator, type Page, test } from "playwright/test";
import { loadCatalogSources, loadComponentReferences } from "../catalog/source";
import { selectComponents } from "./profiles.ts";
import { storybookURL as origin } from "./urls.ts";

let references: ReturnType<typeof loadComponentReferences>;
let entries: ReturnType<typeof loadCatalogSources>;

test.beforeAll(() => {
  references = loadComponentReferences();
  entries = selectComponents(loadCatalogSources(), process.env.COMPONENT_DOCS_ONLY);
});

type Theme = "light" | "dark";
// One test per viewport and theme, so CI can shard them across jobs.
test.describe.configure({ mode: "parallel" });
test.use({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });

const cases = [
  ...(["light", "dark"] as const).map((theme) => ({ width: 1440, height: 1000, theme })),
  ...[320, 768].flatMap((width) =>
    (["light", "dark"] as const).map((theme) => ({ width, height: 844, theme })),
  ),
];

for (const { width, height, theme } of cases)
  test(`component documentation at ${width}px in ${theme}`, async ({ page }) => {
    test.setTimeout(900_000);
    await page.setViewportSize({ width, height });
    const docs = page.frameLocator("#storybook-preview-iframe");
    page.on("pageerror", (error) => console.error(error.message));
    for (const entry of entries) {
      await open(page, entry, theme, width === 1440 && theme === "light");
      if (width === 1440) await checkInteractions(docs, entry.name);
    }
    console.log(`Component docs verified: ${entries.length} components at ${width}px in ${theme}.`);
  });

async function open(page: Page, entry: (typeof entries)[number], theme: Theme, checkCopy: boolean) {
  const docs = page.frameLocator("#storybook-preview-iframe");
  console.log(`Checking ${entry.name} (${theme})`);
  await page.goto(`${origin}/?path=/docs/${entry.docsId}&globals=theme:${theme}`);
  try {
    await docs
      .locator(".reference-api caption")
      .first()
      .filter({ hasText: `${entry.name} API` })
      .waitFor();
    await docs.locator("#reference-accessibility").waitFor();
  } catch (error) {
    console.error(await docs.locator("body").innerText());
    throw error;
  }
  await docs.locator(`html[data-theme="${theme}"]`).waitFor();
  if (checkCopy) {
    assert.equal(
      await docs.locator(".reference-api caption").first().innerText(),
      `${entry.name} API`,
    );
    assert.deepEqual(
      await docs.locator("#reference-props > ul > li code").allTextContents(),
      references[entry.name]?.guide.tips.flatMap((text) =>
        [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1]),
      ),
    );
    for (const group of ["provides", "authoring", "verify"] as const) {
      assert.deepEqual(
        await docs
          .locator(`#reference-accessibility [data-accessibility="${group}"] li`)
          .allTextContents(),
        references[entry.name]?.guide.accessibility[group].map((text) => text.replaceAll("`", "")),
      );
      assert.deepEqual(
        await docs
          .locator(`#reference-accessibility [data-accessibility="${group}"] li code`)
          .allTextContents(),
        references[entry.name]?.guide.accessibility[group].flatMap((text) =>
          [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1]),
        ),
      );
    }
    await docs.getByRole("heading", { name: "Standards and patterns", exact: true }).waitFor();
    assert.ok(
      await docs
        .locator('#reference-accessibility a[href^="https://www.w3.org/TR/WCAG22/#"]')
        .count(),
    );
  }
  const background = await docs
    .locator(".reference-accessibility")
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.equal(background, theme === "light" ? "rgb(233, 236, 241)" : "rgb(30, 34, 41)");
  assert.equal(
    await docs.locator("html").evaluate((el) => el.scrollWidth > el.clientWidth + 1),
    false,
    `${entry.name} overflows the document`,
  );
  if (entry.name === "PageHeader") {
    const trail = docs.getByRole("navigation", { name: "Breadcrumb", exact: true });
    await trail.scrollIntoViewIfNeeded();
    assert.equal(await trail.getByRole("listitem").count(), 3);
    assert.equal(await trail.locator('[aria-current="page"]').innerText(), "Roles");
    assert.deepEqual(await trail.locator('[aria-hidden="true"]').allTextContents(), ["/", "/"]);
    const tops = await trail
      .getByRole("listitem")
      .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
    assert.ok(Math.max(...tops) - Math.min(...tops) <= 1, "Breadcrumb labels must align");
    await trail.getByRole("link", { name: "Settings", exact: true }).focus();
    await page.keyboard.press("Tab");
    assert.equal(
      await trail
        .getByRole("link", { name: "Team", exact: true })
        .evaluate((el) => document.activeElement === el),
      true,
    );
    await page.keyboard.press("Tab");
    assert.equal(
      await docs
        .locator("#anchor--components-pageheader--breadcrumbs")
        .getByRole("button", { name: "Add role", exact: true })
        .evaluate((el) => document.activeElement === el),
      true,
    );
  }
}

async function checkInteractions(docs: FrameLocator, name: string) {
  if (name === "Dialog") {
    assert.equal(
      await docs.getByRole("dialog").count(),
      0,
      "Reading Dialog docs must not launch a modal",
    );
    const trigger = docs
      .locator("#reference-preview")
      .getByRole("button", { name: "Delete project", exact: true });
    await trigger.click();
    const dialog = docs.getByRole("dialog", { name: "Delete project", exact: true });
    await dialog.waitFor();
    await dialog.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await trigger.evaluate((el) => document.activeElement === el), true);
  }
  if (name === "Button") {
    const summary = docs.locator(".reference-controls > summary");
    await summary.focus();
    await summary.press("Enter");
    await docs.locator(".reference-controls[open]").waitFor();
    const children = docs.locator(".reference-controls textarea").first();
    await children.fill("Publish draft");
    await docs
      .locator("#reference-preview")
      .getByRole("button", { name: "Publish draft", exact: true })
      .waitFor();
    await summary.press("Enter");
    assert.equal(await docs.locator(".reference-controls").getAttribute("open"), null);
  }
}
