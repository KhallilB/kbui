import { createThemeScheme, type ThemeScheme } from "@kb.ui/tokens/theme";

export type CatalogSchemeId =
  | "default"
  | "cobalt"
  | "emerald"
  | "amber"
  | "violet"
  | "teal"
  | "smoke";

export type CatalogSchemePreset = {
  readonly id: CatalogSchemeId;
  readonly label: string;
  readonly scheme: ThemeScheme | null;
};

export const CATALOG_SCHEMES: readonly CatalogSchemePreset[] = [
  { id: "default", label: "Persimmon (default)", scheme: null },
  {
    id: "cobalt",
    label: "Cobalt",
    scheme: createThemeScheme({ id: "cobalt", label: "Cobalt", leadHue: 262 }),
  },
  {
    id: "emerald",
    label: "Emerald",
    scheme: createThemeScheme({ id: "emerald", label: "Emerald", leadHue: 155 }),
  },
  {
    id: "amber",
    label: "Amber",
    scheme: createThemeScheme({ id: "amber", label: "Amber", leadHue: 62 }),
  },
  {
    id: "violet",
    label: "Violet",
    scheme: createThemeScheme({ id: "violet", label: "Violet", leadHue: 292 }),
  },
  {
    id: "teal",
    label: "Teal",
    scheme: createThemeScheme({ id: "teal", label: "Teal", leadHue: 202 }),
  },
  {
    id: "smoke",
    label: "Smoke",
    scheme: createThemeScheme({ id: "smoke", label: "Smoke", leadHue: 262, strength: 0.12 }),
  },
];

const SCHEME_BY_ID = new Map<CatalogSchemeId, CatalogSchemePreset>(
  CATALOG_SCHEMES.map((preset) => [preset.id, preset]),
);

const STYLE_SELECTOR = 'style[data-kbui-scheme="true"]';

export function isCatalogSchemeId(value: unknown): value is CatalogSchemeId {
  return typeof value === "string" && SCHEME_BY_ID.has(value as CatalogSchemeId);
}

export function catalogSchemeById(id: string | undefined): ThemeScheme | null {
  if (!isCatalogSchemeId(id)) return null;
  return SCHEME_BY_ID.get(id)?.scheme ?? null;
}

/** Applies or removes a generated ThemeScheme stylesheet on the target document. */
export function applyCatalogScheme(
  doc: Document | null | undefined,
  schemeId: CatalogSchemeId | undefined,
  scopeSelector = ":root",
): void {
  if (!doc?.head) return;
  const existing = doc.head.querySelector(STYLE_SELECTOR);
  const scheme = catalogSchemeById(schemeId);
  if (!scheme) {
    existing?.remove();
    delete doc.documentElement.dataset.kbScheme;
    return;
  }
  const style = existing ?? doc.createElement("style");
  if (!existing) {
    style.setAttribute("data-kbui-scheme", "true");
    doc.head.appendChild(style);
  }
  style.textContent = scheme.toCss(scopeSelector);
  doc.documentElement.dataset.kbScheme = scheme.id;
}
