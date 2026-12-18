import { describe, expect, test } from "bun:test";
import {
  applyCatalogScheme,
  CATALOG_SCHEMES,
  catalogSchemeById,
  isCatalogSchemeId,
} from "../site/catalog-scheme";

function fakeDocument() {
  const styles: Array<{
    attributes: Record<string, string>;
    textContent: string;
    removed: boolean;
    setAttribute(name: string, value: string): void;
    remove(): void;
  }> = [];
  const dataset: Record<string, string | undefined> = {};
  return {
    styles,
    dataset,
    doc: {
      documentElement: { dataset },
      head: {
        querySelector(selector: string) {
          if (selector !== 'style[data-kbui-scheme="true"]') return null;
          return (
            styles.find(
              (node) => !node.removed && node.attributes["data-kbui-scheme"] === "true",
            ) ?? null
          );
        },
        appendChild(node: (typeof styles)[number]) {
          styles.push(node);
          return node;
        },
      },
      createElement(tag: string) {
        if (tag !== "style") throw new Error(`Unexpected tag: ${tag}`);
        const node = {
          attributes: {} as Record<string, string>,
          textContent: "",
          removed: false,
          setAttribute(name: string, value: string) {
            node.attributes[name] = value;
          },
          remove() {
            node.removed = true;
          },
        };
        return node;
      },
    } as unknown as Document,
  };
}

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
    const { doc, styles, dataset } = fakeDocument();

    applyCatalogScheme(doc, "cobalt");
    expect(styles).toHaveLength(1);
    expect(styles[0]?.removed).toBe(false);
    expect(styles[0]?.textContent).toContain("@layer kbui.overrides");
    expect(styles[0]?.textContent).toContain('[data-theme="light"]');
    expect(styles[0]?.textContent).toContain('[data-theme="dark"]');
    expect(dataset.kbScheme).toBe("cobalt");

    applyCatalogScheme(doc, "emerald", ".kbui-catalog");
    expect(styles).toHaveLength(1);
    expect(styles[0]?.textContent).toContain(".kbui-catalog");
    expect(dataset.kbScheme).toBe("emerald");

    applyCatalogScheme(doc, "default");
    expect(styles[0]?.removed).toBe(true);
    expect(dataset.kbScheme).toBeUndefined();

    // Missing document is a safe no-op.
    expect(() => applyCatalogScheme(null, "cobalt")).not.toThrow();
    expect(() => applyCatalogScheme(undefined, "default")).not.toThrow();
  });
});
