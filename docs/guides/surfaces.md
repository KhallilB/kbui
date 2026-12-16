# Surfaces

Use a surface level to show where a region sits relative to its surroundings.
Load the kbui CSS bundle, then set `data-kb-surface` on the element you want to
paint. The CSS supplies its fill, text color, border and shadow.

```html
<section data-kb-surface="flush">
  <h2>Delivery details</h2>
  <div data-kb-surface="recessed">Tracking number pending</div>
</section>
```

Set padding and corner radius in your own stylesheet. The surface attribute is
visual. Use the HTML element and accessible name that fit the content.

## Choose a level

| Level | Appearance | Use it for |
| --- | --- | --- |
| `recessed` | An inward shadow and a well fill | Fields, tracks and inset regions |
| `flat` | The page fill and a border, with no shadow | Bounded regions at page level |
| `flush` | A distinct fill and border, with no shadow | Inline cards and sections that sit on the surrounding plane |
| `raised` | A raised fill and a short outward shadow | Controls and other elements that lift off the surrounding plane |
| `floating` | A surface fill and a broad outward shadow | Popups, menus and overlays |
| `ghost` | Inherited text on the surrounding surface | Layout wrappers and visually quiet affordances |

`ghost` adds no paint or border. Interactive elements still need a visible
focus indicator and a clear cue for states such as selection or error.

## Set the depth

Use `data-kb-depth` on any ancestor, including `<html>`, or on the surface
itself. The closest setting wins. You can set `standard` inside a region to
restore the default.

| Depth | Effect on recessed, raised and floating surfaces |
| --- | --- |
| `subtle` | Shorter or softer shading |
| `standard` | Default shading |
| `expressive` | Stronger shading for the same level |
| `off` | No shadow. Fill, text and border still identify the surface. |

```html
<div data-kb-depth="subtle">
  <section data-kb-surface="raised">Account settings</section>
  <aside data-kb-surface="floating" data-kb-depth="off">Help</aside>
</div>
```

## Customize a surface

Each painted level exposes `--kb-surface-<level>-bg`, `-fg`, `-border` and
`-shadow`. Recessed, raised and floating also have `-shadow-subtle` and
`-shadow-expressive` variants. Override those variants on the element that owns
`data-kb-depth`. If you use the tokens directly in your own CSS, apply the
matching foreground and background together.

The tokens follow the light and dark theme, including inside a nested
`data-theme` scope. In forced colors the painted levels use `Canvas` for their
fill and `CanvasText` for text and borders, with shadows removed at every
depth. If you override colors, test the actual foreground and fill in both
themes and keep system colors available in forced-colors mode.

When authoring a kbui component, choose one level and use the surface and
[motion tokens](motion.md) where applicable. The CSS baseline is available for
opt-in markup. Existing kbui components migrate to these levels separately and
continue to support their [component tokens](restyling.md). WebGL surface
rendering is upcoming.
