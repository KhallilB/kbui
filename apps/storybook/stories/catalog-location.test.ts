import { expect, test } from "bun:test";
import { normalizeCatalogLocation } from "../site/catalog-location";

test("canonical catalog URL preserves selection, theme, unrelated query and hash", () => {
  const original = new URL(
    "https://example.com/kbui/components/?component=input&state=recipe&theme=dark&tag=a%20b&tag=b#api",
  );
  const result = normalizeCatalogLocation(original);
  expect(result.redirect).toBe(false);
  expect(result.url.href).toBe(original.href);
  expect(result.url).not.toBe(original);
});

function checkLegacy(path: string, view: string, destination = path) {
  const input = new URL(
    `https://example.com${path}?view=${view}&skin=current&component=input&state=recipe&theme=dark&tag=a&tag=b#api`,
  );
  const qa = destination !== path;
  if (qa) input.searchParams.set("compare", "true");
  const before = input.href;
  const result = normalizeCatalogLocation(input);
  expect(input.href).toBe(before);
  expect(result.redirect).toBe(qa);
  expect(result.url.href).toBe(
    `https://example.com${destination}?component=input&state=recipe&theme=dark&tag=a&tag=b${qa ? "&compare=true" : ""}#api`,
  );
}

for (const view of ["live", "directory"])
  test(`legacy ${view} stays in catalog`, () => checkLegacy("/kbui/components/", view));

for (const prefix of ["", "/kbui"]) {
  for (const ending of ["/", "/index.html", ""]) {
    test(`legacy overview stays on ${prefix}/components${ending}`, () =>
      checkLegacy(`${prefix}/components${ending}`, "overview"));
    test(`legacy QA redirects from ${prefix}/components/qa${ending}`, () =>
      checkLegacy(`${prefix}/components/qa${ending}`, "overview", `${prefix}/components/`));
  }
}

test("legacy QA without a component returns public index with unrelated query intact", () => {
  const result = normalizeCatalogLocation(
    new URL("https://example.com/components/qa/?theme=dark&compare=true&tag=kept#main"),
  );
  expect(result.redirect).toBe(true);
  expect(result.url.pathname).toBe("/components/");
  expect(result.url.search).toBe("?theme=dark&compare=true&tag=kept");
  expect(result.url.hash).toBe("#main");
});

test("obsolete skin alone is removed without redirect", () => {
  const result = normalizeCatalogLocation(
    new URL("https://example.com/components/?skin=sleek&theme=light"),
  );
  expect(result.redirect).toBe(false);
  expect(result.url.search).toBe("?theme=light");
});
