import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import {
  applyCatalogScheme,
  CATALOG_SCHEMES,
  catalogSchemeById,
  isCatalogSchemeId,
} from "../site/catalog-scheme";

describe("catalog-scheme", () => {
  test("exposes default no-op scheme and valid OKLCH presets powered by createThemeScheme", () => {
    expect(CATALOG_SCHEMES[0]?.id).toBe("default");
    expect(catalogSchemeById("default")).toBeNull();
    expect(isCatalogSchemeId("cobalt")).toBe(true);
    expect(isCatalogSchemeId("nonexistent")).toBe(false);

    const cobalt = catalogSchemeById("cobalt");
    expect(cobalt).not.toBeNull();
    expect(cobalt?.lightVars["--kb-color-accent"]).toContain("oklch(");
    expect(cobalt?.lightVars["--kb-color-accent-ink"]).toContain("oklch(");
    expect(cobalt?.lightVars["--_kb-resin-core"]).toContain("oklch(");
  });

  test("injects @layer kbui.overrides CSS for active scheme and removes it on default", () => {
    const doc = new JSDOM().window.document;
    const { dataset } = doc.documentElement;
    const styles = doc.head.getElementsByTagName("style");

    applyCatalogScheme(doc, "cobalt");
    expect(styles).toHaveLength(1);
    const original = styles[0];
    expect(styles[0]?.textContent).toContain("@layer kbui.overrides");
    expect(styles[0]?.textContent).toContain('[data-theme="light"]');
    expect(styles[0]?.textContent).toContain('[data-theme="dark"]');
    expect(dataset.kbScheme).toBe("cobalt");

    applyCatalogScheme(doc, "emerald", ".kbui-catalog");
    expect(styles).toHaveLength(1);
    expect(styles[0]).toBe(original);
    expect(styles[0]?.textContent).toContain(".kbui-catalog");
    expect(dataset.kbScheme).toBe("emerald");

    applyCatalogScheme(doc, "default");
    expect(styles).toHaveLength(0);
    expect(dataset.kbScheme).toBeUndefined();

    // Missing document is a safe no-op.
    expect(() => applyCatalogScheme(null, "cobalt")).not.toThrow();
    expect(() => applyCatalogScheme(undefined, "default")).not.toThrow();
  });
});
