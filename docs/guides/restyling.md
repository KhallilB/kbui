# Restyling kbui

Style kbui components the same way you style your own elements. kbui's CSS sits in the `kbui` cascade layer, so any rule you write outside a layer wins over it, whatever its specificity. You do not need kbui class names or tokens to change one component.

Published packages use monochrome and persimmon defaults shared with the documentation site. Import `@kb.ui/react/styles.css` once; no site theme stylesheet is needed. The palette lives in `packages/tokens/tokens.json`: reading containers such as `Card` stay flat matte stone so interactive controls stand out on top of them. For package choices and upgrades, follow the [installation guide](using-kbui.md).

## Style one component

Pass a class with `className`. It lands on the component's root element:

```tsx
<Button className="checkout">Pay</Button>
```

```css
.checkout { background: #0b6e4f; border-radius: 999px; }
```

Components with inner parts also take `classNames`, keyed by part. `Split` uses `classNames={{ track: "project-column" }}` for its column tracks. The props type lists every part, so your editor completes the names:

```tsx
<Input label="Email" classNames={{ control: "signup-input", label: "signup-label" }} />
<Select label="View" value={view} onValueChange={setView} options={options}
  classNames={{ control: "rounded-none", popup: "shadow-xl" }} />
```

`style` works too. Ordinary inline declarations beat stylesheet rules; a stylesheet declaration with `!important` can still override them.

State is exposed through `data-*` attributes, so you can style it without kbui names. Examples: `data-variant`, `data-size`, `data-disabled`, `data-checked`, `data-open`, `data-highlighted` and `data-invalid`.

```css
.checkout:hover { background: #095c42; }
.checkout[data-disabled] { opacity: 0.5; }
```

CSS Modules and other scoped class names work the same way.

### Tailwind CSS v4

Declare the layer order once, before Tailwind's import, so utilities win and Tailwind's preflight stays below kbui:

```css
@layer theme, base, kbui, components, utilities;
@import "tailwindcss";
```

```tsx
<Button className="rounded-full bg-emerald-700">Pay</Button>
<Input label="Email" classNames={{ control: "rounded-none border-black" }} />
```

### Global resets

An unlayered element rule, such as `button { padding: 0; }`, also beats kbui and reaches its components. Put resets and other base styles in a layer declared before `kbui`:

```css
@layer reset, kbui;
@layer reset {
  button { padding: 0; }
}
```

## Theme every component with tokens

Tokens restyle every component at once, in light and dark. Components read every color, size, type and timing value from them. Token kinds, naming and aliases are described in [Tokens](../tokens.md).

### Write the override

Load the overrides after kbui. Rules outside a layer, or in a layer declared after `kbui`, win in every theme.

```css
@import "@kb.ui/react/styles.css";
@import "./restyle.css";
```

Which selector to use depends on whether the token changes between light and dark:

| Token | Selector | Example |
|---|---|---|
| Scale, motion and component tokens that are not colors | `:root` | `:root { --kb-radius-md: 2px; }` |
| Colors, materials and any token that aliases one | `:root, [data-theme]` | `:root, [data-theme] { --kb-color-accent: light-dark(#0b6e4f, #7fd1ae); }` |

`light-dark()` takes the light value first and the dark value second. kbui sets `color-scheme` on `:root` and on every `[data-theme]` container, so one declaration resolves correctly under the system setting, a forced `data-theme` on `<html>` and nested theme containers. The `[data-theme]` part of the selector is required: theme containers redeclare theme-dependent tokens, and without it a nested container falls back to kbui's values.

Values that cannot be written with `light-dark()`, such as a shadow list that differs between themes, need one rule per theme:

```css
:root, [data-theme="light"] { --kb-material-panel-shadow: 0 1px 2px rgb(0 0 0 / 0.1); }
[data-theme="dark"] { --kb-material-panel-shadow: none; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --kb-material-panel-shadow: none; }
}
```

### Common changes

| Goal | Tokens to set |
|---|---|
| [Attention colors](../tokens.md#attention-colors) for required actions | `--kb-color-attention`, `--kb-color-attention-hover`, `--kb-color-attention-fg`, `--kb-color-attention-ink` |
| Brand accents and indicators | `--kb-color-accent`, `--kb-color-accent-hover`, `--kb-color-accent-fg`, `--kb-color-ring` |
| Filled actions and primary selection | `--kb-color-action`, `--kb-color-action-hover`, `--kb-color-action-fg` |
| Page and surface colors | `--kb-color-bg`, `--kb-color-fg`, `--kb-color-muted`, `--kb-color-surface`, `--kb-color-border` |
| Typeface | `--kb-font-sans`, `--kb-font-mono`, `--kb-font-weight-regular`, `--kb-font-weight-medium`, `--kb-font-weight-strong` |
| Type sizes | `--kb-text-body-size`, `--kb-text-control-size`, `--kb-text-small-size`, `--kb-text-caption-size`, `--kb-text-h1-size` to `--kb-text-h4-size` |
| Shape | `--kb-radius-sm`, `--kb-radius-md`, `--kb-radius-lg`; component radii such as `--kb-callout-radius` and `--kb-toolbar-radius` |
| Density | `--kb-space-1` to `--kb-space-8`, `--kb-control-height-*`, `--kb-control-padding-*`, `--kb-control-text-*`; component aliases such as `--kb-button-height-*` and `--kb-input-height-*` |
| Motion | `--kb-motion-duration-*`, `--kb-motion-easing-*`, `--kb-button-motion-duration`, `--kb-dialog-motion-duration`, `--kb-popup-motion-duration`, `--kb-switch-duration` |
| Depth and material | `--kb-material-*` for shared shadows and faces; `--kb-panel-*` and `--kb-status-*` for panels and status chips |

Set action fill, hover and text together. Dark primary actions use a deeper fill with white text; the bright brand accent remains available for indicators. A custom palette can override both modes on the same theme scope:

```css
:root, [data-theme] {
  --kb-color-action: light-dark(#0b6e4f, #145c45);
  --kb-color-action-hover: light-dark(#084f39, #0b4936);
  --kb-color-action-fg: #ffffff;
}
```

Keep action text at least 4.5:1 against both rendered fills, including any sheen or overlay. The default dark action uses white text; a custom palette should choose its foreground for contrast rather than assume dark mode always needs white. Segmented `RadioGroup` defaults share the action pair. Changing the brand accent alone does not replace the dark action colors.

### Generate an accent scheme with `@kb.ui/tokens/theme`

If you want a full light and dark accent palette from a single hue without hand-tuning contrast, use `createThemeScheme` from `@kb.ui/tokens/theme`. It has zero runtime dependencies, clamps OKLCH chroma inside sRGB, enforces at least 4.5:1 WCAG contrast on both modes, and leaves neutral canvas and text tokens untouched.

```ts
import { createThemeScheme } from "@kb.ui/tokens/theme";

const cobalt = createThemeScheme({ id: "cobalt", label: "Cobalt", leadHue: 262 });
const css = cobalt.toCss(); // @layer kbui.overrides for :root, [data-theme], [data-kb-theme], and prefers-color-scheme
```

Hues in `[350, 360) ∪ [0, 40]` are reserved for danger tones so primary actions never look destructive; pass `allowDangerHue: true` only when you intentionally override that guard. Generated schemes emit `--kb-color-accent*`, `--kb-color-accent-ink`, `--kb-color-action*`, `--kb-color-ring`, and `--_kb-resin-core` across light and dark modes, keeping both button fills and inline accent ink at `>= 4.5:1` contrast. You can apply `cobalt.lightVars` and `cobalt.darkVars` directly in JS or inject `cobalt.toCss(".my-scope")` for a scoped container.

Use `Button` variants when they fit. Local classes may change colors as well as layout and shape; check intentional overrides in both themes, including hover, focus and disabled states. For component contributions, follow [Theme and state support](adding-a-component.md#theme-and-state-support).

Global scale tokens move every component that aliases them. Component tokens take precedence for the controls that read them. For example, `--kb-button-height-md` also reaches the components that alias the medium Button height. `packages/tokens/tokens.json` lists every token with its default.

Hairline borders and focus-ring widths have no tokens because they protect legibility and accessibility. A class can still change them; keep focus rings visible. `--kb-control-touch-min` sets the minimum control size on coarse pointers and narrow screens, and `--kb-button-touch-min` aliases it; keep it at 44px or more. See [Control sizes](../tokens.md#control-sizes).

### Restyle part of a page

To retheme a section with tokens, put `data-theme` on the wrapper together with the restyle class. The attribute makes the wrapper rebind theme-dependent aliases against the wrapper's values:

```html
<section class="brand-b" data-theme="light">…</section>
```

```css
.brand-b {
  --kb-color-bg: #f4f1ff;
  --kb-color-accent: #5b3cc4;
  --kb-color-accent-fg: #ffffff;
  --kb-color-action: #5b3cc4;
  --kb-color-action-hover: #462c9f;
  --kb-color-action-fg: #ffffff;
}
```

Without `data-theme`, an alias such as `--kb-panel-background` keeps the value resolved at `:root`. To set a control height on a wrapper, override its component token such as `--kb-button-height-md`. Set the shared height scale on `:root` to update all components that alias it. `Dialog`, `Menu` and `Tooltip` render into `<body>`, outside the wrapper, so they use the page's restyle by default. Pass a stable themed wrapper as `container` to keep a nested theme; see [forms and overlays](forms-and-overlays.md#theme-hosts-and-portals).

Set `--kb-color-bg` for the page canvas and `--kb-material-surface-bg` for elevated content such as Cards, Panels, Dialogs and popups. The default light theme separates white content surfaces from the chalk canvas; a theme that wants one shared fill can set both roles.

### Paper theme

Keep a print proof light even when the surrounding page is dark. After you [import the stylesheet](using-kbui.md), try this example in your app or open **Themes → Paper → Review** in Storybook.

```tsx
import { Button, Heading, Status } from "@kb.ui/react";
import { useState } from "react";

export function PaperReview() {
  const [approved, setApproved] = useState(false);
  const paper = {
    "--kb-color-bg": "#fffaf0",
    "--kb-font-display": "Georgia, serif",
    "--kb-control-focus-ring": "#274778",
    "--kb-control-focus-offset": "3px",
    "--kb-button-edge-size": "3px",
    "--kb-button-primary-edge": "#722707",
  };
  return (
    <section
      data-theme="light"
      data-kb-renderer="css"
      style={{
        ...paper,
        display: "grid",
        justifyItems: "start",
        gap: "1rem",
        padding: "1.5rem",
        background: "var(--kb-color-bg)",
        color: "var(--kb-color-fg)",
      }}
    >
      <Heading size="xl">Print proof</Heading>
      <Status live tone={approved ? "success" : "attention"}>
        {approved ? "Approved" : "Approval needed"}
      </Status>
      <Button onClick={() => setApproved(!approved)}>
        {approved ? "Undo approval" : "Approve"}
      </Button>
    </section>
  );
}
```

Tab to **Approve** to see the blue focus ring outside the button. The CSS renderer keeps the inset edge visible without changing the button’s hit area. Choose **Approve** to hear the status change, then **Undo approval** to reset the example.

Use `attention` for a required action and `warning` for a risk. Keep the action in the text so the message still works in forced colors, where the system supplies the focus color and hides the decorative edge.

## Style a new surface or transition

Apply a [surface level](surfaces.md) to your markup for a themed fill, border
and shadow. Set `data-kb-depth` on `<html>`, a region or the surface itself.
Use `subtle` for softer depth, `expressive` for stronger depth, `standard` to
restore the default or `off` for static paint. The closest setting wins.

To keep your CSS fills visible during interaction, set `data-kb-renderer="css"`.
Use `data-kb-renderer="auto"` on a nested region to [restore automatic rendering](surfaces.md#choose-the-renderer).

For custom transitions, pair the `--kb-motion-easing-spring-<name>` token with
its matching duration. Use the [motion guide](motion.md) for browser fallbacks
and reduced-motion handling. Existing kbui components use the component tokens
listed in the [token reference](../tokens.md).

## Part 2. Style a conversation and its navigation

**Composer.** Let [Textarea](../../packages/react/docs/components/Textarea.md) size itself with `autoGrow` and cap it with `maxRows`. Adjust `--kb-textarea-padding-block` instead of setting a fixed height. Pair `onSubmitShortcut` with a visible send button. Use [ScrollArea](../../packages/react/docs/components/ScrollArea.md) with `stickToBottom` for the thread so readers can scroll back while new messages arrive.

**Workflow.** Set `--kb-stepper-gap` on [Stepper](../../packages/react/docs/components/Stepper.md) to change the distance between steps. Keep the current step distinct from completed steps and test long labels at narrow widths.

**Command palette.** Set `--kb-command-palette-width` and `--kb-command-palette-max-height` on the [dialog](../../packages/react/docs/components/CommandPalette.md) or a theme ancestor of its portal. Use the `heading`, `hint` and `footer` class slots for local changes. Check the highlighted row, its description and key caps in both themes. Keep the loading message visible below the scrolling list.

## Check a restyle

1. Run `bun run storybook` and open a component story.
2. Use the theme switch in the toolbar to review light and dark.
3. Check text contrast against `--kb-color-bg`, `--kb-color-surface` and each `-fg` pairing. The Storybook accessibility panel reports failures.
