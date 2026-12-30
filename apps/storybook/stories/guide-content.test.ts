/// <reference types="vite/client" />
import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GuideContent } from "../site/GuideContent";

test("shared guides render Markdown and let embedded docs navigate the top-level site", () => {
  const html = renderToStaticMarkup(
    createElement(GuideContent, {
      markdown:
        "# Guide\n\nUse [Heading](../../packages/react/docs/components/Heading.md).\n\n<script>alert(1)</script>",
      path: "docs/guides/restyling.md",
      siteRoot: "../",
      linkTarget: "_top",
    }),
  );
  expect(html).toContain('href="../components/?component=heading"');
  expect(html).toContain('target="_top"');
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("<h1>");
});

test("each table scroll region has a distinct name", () => {
  const table = "| A | B |\n| --- | --- |\n| 1 | 2 |";
  const html = renderToStaticMarkup(
    createElement(GuideContent, {
      markdown: `${table}\n\nText.\n\n${table}`,
      path: "docs/guides/restyling.md",
      siteRoot: "../",
    }),
  );
  expect(html).toContain('aria-label="Reference table 1"');
  expect(html).toContain('aria-label="Reference table 2"');
  expect(html.match(/<table/g)?.length).toBe(2);
});

test("attributed fences retain their native code attributes and exact escaped text", () => {
  const html = renderToStaticMarkup(
    createElement(GuideContent, {
      markdown: '```tsx id="attributed-source"\nconst value = "<&>";\n\n```',
      path: "docs/guides/restyling.md",
      siteRoot: "../",
    }),
  );
  expect(html).toContain('<pre tabindex="0">');
  expect(html).toContain('id="attributed-source"');
  expect(html).toContain("const value = &quot;&lt;&amp;&gt;&quot;;\n</code>");
  expect(html).not.toContain("data-block");
});

test("single and repeated fences keep stable distinct source names across renders", () => {
  const render = (markdown: string) =>
    renderToStaticMarkup(
      createElement(GuideContent, {
        markdown,
        path: "docs/guides/restyling.md",
        siteRoot: "../",
      }),
    );
  const fence = '```tsx\nconst value = "<&>";\n```';
  const repeated = render(`${fence}\n\n${fence}`);
  const labels = (html: string) =>
    [...html.matchAll(/aria-label="(Code example [^"]+)"/g)].map((match) => match[1]);
  expect(labels(repeated)).toEqual(["Code example 1", "Code example 2"]);
  expect(labels(render(`${fence}\n\n${fence}`))).toEqual(labels(repeated));
  expect(labels(render(fence))).toEqual(["Code example 1"]);
  expect(repeated).not.toContain('role="status"');
  expect(repeated).not.toContain("<button");
});
