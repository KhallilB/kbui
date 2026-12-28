# Surfaces

Use a surface level to show where a region sits relative to its surroundings.
Load the kbui CSS bundle, then set `data-kb-surface` on the element you want to
paint. The CSS supplies its fill, text color, border and shadow.

```html
<section data-kb-surface="flat">
  <h2>Delivery details</h2>
  <div data-kb-surface="recessed">Tracking number pending</div>
</section>
```

Set padding and corner radius in your own stylesheet. The surface attribute is
visual. Use the HTML element and accessible name that fit the content.

## Choose a level

| Level | Appearance | Use it for |
| --- | --- | --- |
| `recessed` | Matte inset well with an inward shadow | Fields, tracks and inset regions |
| `flat` | Matte ground at page level | Reading surfaces, layout and data views |
| `flush` | Inlaid satin resin | Secondary actions and selection controls |
| `raised` | Cast resin above the surrounding plane | Primary and destructive actions |
| `floating` | Frosted glass with a broad shadow | Popups, menus and overlays |
| `ghost` | Clear at rest with a resin tint on hover | Quiet links, disclosure triggers and icon actions |

Keep focus and states such as selection or error visible independently of the
surface paint.

## Set the depth

Use `data-kb-depth` on any ancestor, including `<html>`, or on the surface
itself. The closest setting wins. You can set `standard` inside a region to
restore the default.

| Depth | Lift scale | Wave energy | Dispersion |
| --- | ---: | ---: | ---: |
| `subtle` | 0.77 | 0.55 | 0.16 |
| `standard` | 1 | 1 | 0.28 |
| `expressive` | 1.38 | 1.25 | 0.40 |
| `off` | 0 | 0 | 0 |

The CSS baseline uses the lift scale and adjusts shadow strength.
The React compositor uses wave energy and dispersion.
`off`, reduced motion and forced colors use static fills and borders.

```html
<div data-kb-depth="subtle">
  <section data-kb-surface="raised">Account settings</section>
  <aside data-kb-surface="floating" data-kb-depth="off">Help</aside>
</div>
```

## Customize a surface

Use the matching `--kb-surface-<level>-bg`, `-fg`, and `-border` for painted
surfaces. `ghost` uses `-bg-hover` and `-border-hover` with inherited text.
Surface colors follow light and dark theme scopes. Forced colors use the
visitor's `Canvas` and `CanvasText` colors.

With the CSS baseline, native buttons marked `flush` or `raised` lift and
press using [motion tokens](motion.md). Floating surfaces use blur where the
browser supports it, with a solid fill as the fallback. These styles work
without JavaScript or WebGL.

## Opt in from a React control

Use `useResinSurface(ref, { material })` from `@kb.ui/react` on a control
with a matching `data-kb-surface` value. Attach `handlers` to the control and
apply `labelStyle` to every child that rides the moving cap (the text label
and any leading or trailing icon or check indicator). Use the control's
existing event handling and semantics. The hook sets `data-kb-resin-mode`
for CSS fallback and returns the current mode as `activeMode`.

Set `data-kb-overlay-surface` on the popup that paints the overlay background.
Keep the backdrop outside that popup. The shared overlay canvas sits beneath
the popup content. If several separate marked popups are open, the last one
in document order gets the canvas and the others use CSS.

The hook also accepts `material: "dock"` for a custom active indicator. Use
`dockOffset` to set the separation between the lobes in CSS pixels. Give
the indicator enough room for both lobes. The shader fits them within the
registered element's bounds and bleed.

## Choose the renderer

Set `data-kb-renderer="css"` on `<html>`, a region or a control to paint resin
surfaces with CSS. This keeps depth shadows, hover lift and press transitions
when motion is enabled. If every surface uses CSS, kbui creates no WebGL
context or compositor canvas.

The closest setting in the DOM wins, even when you change it after mount.
Use `data-kb-renderer="auto"` inside a CSS region to restore the default.
WebGL still requires browser support, a compatible layout, depth enabled,
normal motion and forced colors off.

Outside overlays, resin paints on one page-wide canvas at `z-index: 0`. A
control uses CSS when its layout would paint over that canvas:

- An ancestor with a background sits inside, or is itself, a box that is
  positioned or `preserve-3d`, has layout or paint containment
  (`content-visibility` included) or a `view-transition-name`, names a
  layer-creating property such as `transform` in `will-change`, or has a
  running or filling animation of one, such as `opacity`.
- An ancestor sets `z-index`, `isolation` or partial `opacity`, or is `fixed`
  or `sticky`.
- An ancestor transforms, filters, clips, masks or blends its content.

## Form fields

Field wells in `Input`, `Textarea`, `Select`, `Combobox`, `MultiSelect`,
`NumberField` and `FileInput` carry `data-kb-surface="recessed"` and paint
from `--kb-surface-recessed-bg`, `-border`, `-face` and `-shadow`. Their
inset shading follows `data-kb-depth`. Unlike moving surfaces, field wells
keep their shading under reduced motion, because a well never moves. `off`
and forced colors remove it.

`Checkbox` starts flush and uses a raised accent face when checked or mixed.
Only the mark moves on hover and press. `RadioGroup` keeps a recessed well
with a raised dot for the selected option. `Fieldset`, `Form`,
`FormSection`, `FormActions` and `ErrorSummary` stay flat containers with no
depth.

`Input`, `Select`, `NumberField` and the `ToggleGroup` tray accept
`surfaceState="proposed" | "committed"`. It sets `data-kb-surface-state` on
the component root. Proposed draws a dashed, tinted well. Committed draws a
solid sealed border. Restyle both with the `--kb-surface-state-*` tokens. The
state is visual only, so pair it with a short `stateIndicator` text. The
indicator joins the control's description and leaves its name unchanged.
Invalid borders and focus rings still win over both states.

## Surface design invariants

Keep every component aligned to these five rules so WebGL, CSS fallback,
light, dark and forced colors feel like one coherent system:

1. **Color parity (`--_kb-resin-core`):** Bind `--_kb-resin-core` to the exact
   semantic fill token used in CSS mode — including selected, pressed and
   danger states. Never leave a neutral surface token on an accented state.
2. **Unified cap travel:** Apply `labelStyle` to every visible child on a
   moving `raised` or `flush` cap (label, icons, check indicators) so nothing
   shears vertically on hover or press. Keep movement strictly vertical; never
   add horizontal label parallax.
3. **Fixed hit area in CSS fallback:** In `data-kb-resin-mode="css"`, keep the
   interactive element's hit box stationary and translate its inner content so
   hovering the bottom edge never jitters or overlaps nearby toolbar controls.
4. **One studio room across materials:** `raised` renders a precision `2.2px`
   clear optical bevel (zero frosted white wash), crisp `1px` top specular
   shoulder, translucent side-wall gradient with a subtle bottom desk meniscus,
   top-face wave shimmer, and dark-horizon contour definition on light fills.
   `flush` renders an inlaid satin lens inside a milled pocket cavity strictly
   within its footprint (no outer fringe). `ghost` condenses from the pointer
   with a thin refractive perimeter rim and clear center behind text.
5. **Contained 3D waves:** Solitary waves glide across the top face and cascade
   90° down the extruded side-wall within the surface footprint — never a 2D
   rim bulge spilling outward into adjacent `4px`-spaced controls.

## Extending across component families

Keep one visual rule across all components: **quiet matte stone for reading,
alive optical resin for touch, frosted glass for overlays.** Optical resin
stands out only when surrounding containers stay calm and matte.

| Family | Surface role | How it stays cohesive without noise |
| --- | --- | --- |
| **Containers & data** (`Card`, `Panel`, `Table`, `TreeList`, `Stat`, layout) | `flat` (pure CSS) | Zero WebGL. Share the 10° overhead softbox direction via a quiet border and matte ground so interactive resin reads immediately. |
| **Fields & tracks** (`Input`, `Textarea`, `Select`, `Combobox`, `CodeBlock`, `Tabs` tray, `Switch`/`Progress` tracks, `Toolbar`) | `recessed` (pure CSS) | Milled negative well with a soft top inner cavity shadow and crisp bottom catch-light hairline, giving resin beads and active pills a physical seat. |
| **Small tactile beads & active pills** (`Switch` thumb, `Tabs` active pill, `Progress` indicator) | `raised` / `dock` (WebGL) | Scale `jacket` and `bevel` proportionally to `min(width, height)` so small circles (`16–22px`) look like polished cast jewels rather than pinched rectangles. Checked `Checkbox` and `RadioGroup` indicators stay pure CSS. |
| **Secondary & unselected controls** (`Button` secondary, `ToggleButton`, `FilterChip`) | `flush` (WebGL) | Flush inlaid satin lens seated cleanly inside its footprint that rises `+1.3px` on hover and recesses `-1.0px` with top-edge cavity occlusion on press; `ToggleButton` and `FilterChip` promote to `raised` when pressed or selected. |
| **Quiet & high-density actions** (`Button` ghost, `Accordion`/`Disclosure` headers, `CopyableText` copy button, standalone `Link`, `Menu` rows) | `ghost` (WebGL) | Zero visual mass at rest; pointer-centered condensing meniscus on hover or focus with a `0.48s` asymmetric exhale. |
| **Overlays** (`Dialog`, `Drawer`, `Popover`, `Menu`, `Toast`, `Tooltip`) | `floating` (CSS frost + spring kernel) | Translucent frosted glass with `backdrop-filter: blur(12px)` and spring enter/exit; controls *inside* mount on the compositor's `overlay` plane above the backdrop. |

## Component lookup

All 70 components use this surface system. Each component appears under its main
surface level. Compound controls can use different levels for their parts, such
as a recessed `Switch` track with a raised bead, a recessed `Tabs` tray with a
raised active pill, or a recessed `Progress` track with a raised indicator.
`Stepper` seats upcoming steps in recessed wells and raises the current and
completed steps as caps.
`Button` variants use `raised` for primary and danger, `flush` for secondary and
`ghost` for quiet actions.

| Primary level | Components |
| --- | --- |
| `recessed` | `Code`, `CodeBlock`, `Combobox`, `FileInput`, `Input`, `MultiSelect`, `NumberField`, `Progress`, `RadioGroup`, `Select`, `Stepper`, `Switch`, `Tabs`, `Textarea`, `ToggleGroup`, `Toolbar` |
| `flat` | `Avatar`, `Badge`, `Callout`, `Card`, `Collection`, `CollectionList`, `CollectionRow`, `Container`, `Dashboard`, `DescriptionList`, `EmptyState`, `ErrorSummary`, `Fieldset`, `Form`, `FormActions`, `FormSection`, `Gallery`, `Grid`, `Heading`, `Image`, `Inline`, `Kbd`, `PageHeader`, `Panel`, `ScrollArea`, `Separator`, `Settings`, `Skeleton`, `Spinner`, `Split`, `Stack`, `Stat`, `StatsRow`, `Status`, `SupportingPane`, `Table`, `Text`, `Thumbnail`, `TreeList` |
| `flush` | `Checkbox`, `FilterChip`, `ToggleButton` |
| `raised` | `Button`, `ConfirmAction` |
| `floating` | `CommandPalette`, `Dialog`, `Menu`, `Popover`, `Toast`, `Tooltip` |
| `ghost` | `Accordion`, `CopyableText`, `Disclosure`, `Link` |
