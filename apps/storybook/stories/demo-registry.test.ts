import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { recipeDefinitions } from "../catalog/content";
import { loadRecipes } from "../catalog/recipes";

const root = resolve(import.meta.dir, "../../..");

const published = {
  "recipes-listdetail": [
    "request-queue",
    "edit-and-validate",
    "retained-draft",
    "search-and-recovery",
    "unavailable-request",
    "empty-queue",
    "long-content",
    "client-validation-blocks-commit",
    "server-errors-act-like-validation",
    "commit-rejection-shows-visible-error",
    "commit-success-applies-and-clears",
    "success-after-leaving-keeps-focus",
    "failure-after-leaving-keeps-draft-and-error",
    "echo-after-failed-commit-keeps-draft",
    "unrendered-field-error-focuses-submit",
    "copy-replaces-strings",
    "form-error-is-not-needs-changes",
    "loading-requests",
    "inside-app-shell",
  ],
  "recipes-inbox": [
    "correspondence",
    "reply-and-drafts",
    "delivery-recovery",
    "filter-and-history",
    "missing-message",
    "empty-inbox",
    "long-letter",
    "pending-delivery",
    "client-validation-blocks-commit",
    "server-errors-act-like-validation",
    "commit-rejection-shows-visible-error",
    "commit-success-applies-and-clears",
    "success-after-leaving-keeps-focus",
    "failure-after-leaving-keeps-draft-and-error",
    "echo-after-failed-commit-keeps-draft",
    "unrendered-field-error-focuses-submit",
    "copy-replaces-strings",
    "saved-replies",
    "form-error-is-not-needs-changes",
    "loading-threads",
    "inside-app-shell",
  ],
  "recipes-requestintake": [
    "submit-request",
    "validation-recovery",
    "assignment-keyboard",
    "empty-directory",
    "app-validation",
    "quantity-recovery",
    "attachment-recovery",
    "repeated-selection-and-removal",
    "attachment-requirement",
  ],
};

test("demos keep the Storybook addresses they were published with", () => {
  const demos = loadRecipes();
  expect(demos.map((demo) => demo.docsId)).toEqual(
    expect.arrayContaining(Object.keys(published).map((id) => `${id}--docs`)),
  );
  for (const [id, stories] of Object.entries(published)) {
    const demo = demos.find((entry) => entry.docsId === `${id}--docs`);
    expect(demo?.stories.map((story) => story.id)).toEqual(
      expect.arrayContaining(stories.map((story) => `${id}--${story}`)),
    );
  }
});

test("demo loading names the unknown component, missing source or missing default story", () => {
  const demo = recipeDefinitions[0];
  if (!demo) throw new Error("Missing fixture demo");
  expect(() => loadRecipes(root, [{ ...demo, components: ["MissingWidget"] }])).toThrow(
    "Unknown recipe component: MissingWidget",
  );
  expect(() => loadRecipes(root, [{ ...demo, files: ["missing.tsx"] }])).toThrow(
    "Missing demo source: missing.tsx",
  );
  expect(() =>
    loadRecipes(root, [{ ...demo, defaultStoryId: "recipes-listdetail--missing" }]),
  ).toThrow("Missing default recipe story");
});
