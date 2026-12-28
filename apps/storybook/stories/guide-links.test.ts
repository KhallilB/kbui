import { expect, test } from "bun:test";
import { guideLink } from "../site/guide-links";

test("canonical guide links keep host prefixes and component anchors", () => {
  const guide = "docs/guides/restyling.md";
  expect(
    guideLink("../../packages/react/docs/components/Input.md#search-composition", guide, "/kbui/"),
  ).toBe("/kbui/components/?component=input#search-composition");
  expect(guideLink("components-and-recipes.md", guide, "/kbui/")).toBe(
    "/kbui/recipes/#system-guide",
  );
  expect(guideLink("#verification", guide, "../")).toBe("#verification");
  expect(guideLink("https://www.w3.org/WAI/", guide, "../")).toBe("https://www.w3.org/WAI/");
  expect(guideLink("javascript:alert(1)", guide, "../")).toBe("#");
});

test("published site links stay on the host that renders the guide", () => {
  const guide = "docs/guides/restyling.md";
  expect(guideLink("https://kbui.kcb.pro/components/?component=textarea", guide, "/kbui/")).toBe(
    "/kbui/components/?component=textarea",
  );
  expect(
    guideLink("https://kbui.kcb.pro/storybook/?path=/docs/recipes-inbox--docs", guide, "../"),
  ).toBe("../storybook/?path=/docs/recipes-inbox--docs");
  expect(guideLink("https://kbui.kcb.pro.evil.test/", guide, "../")).toBe(
    "https://kbui.kcb.pro.evil.test/",
  );
});
