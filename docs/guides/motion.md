# Motion

Pair a spring duration with its easing when you want a control to respond to
touch. Keep optional motion inside `prefers-reduced-motion: no-preference`
so the same state change is immediate when the visitor asks for less motion.

## CSS spring curves

The spring model uses **response** to set how quickly the spring reacts and
**damping** to control how much it overshoots. The CSS curves sample a spring
integrated at 120 Hz. The browser plays those samples through `linear()`.

| Spring | Duration | Use |
| --- | ---: | --- |
| `spring-engage` | 360 ms | Lift as the pointer enters |
| `spring-press` | 320 ms | Compress on press |
| `spring-exhale` | 640 ms | Settle after the pointer leaves |
| `spring-snap` | 400 ms | Return with a firmer stop |

Use `--kb-motion-duration-<spring>` with `--kb-motion-easing-<spring>`.
Set a regular easing first to support browsers that lack `linear()`.

```css
@media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
  .my-control {
    transition: translate var(--kb-motion-duration-spring-exhale) var(--kb-motion-easing-exit);
  }

  @supports (transition-timing-function: linear(0, 1)) {
    .my-control {
      transition-timing-function: var(--kb-motion-easing-spring-exhale);
    }
  }
}
```

Keep focus, selected, checked and error states visible with motion disabled.
The [surface baseline](surfaces.md) disables lift and transitions under reduced
motion, in forced colors and in `data-kb-depth="off"` regions.

## Touch and pointer response

Use `touch-action: pan-y pinch-zoom` on tap controls in vertical scrolling
regions. It preserves scrolling and zoom while tolerating slight sideways
thumb drift. The Button, Switch and native surface buttons use it today.

The WebGL renderer uses a single solitary crest that travels across the top
face and cascades 90° down the extruded side-wall without bulging past the
control's 3D footprint. Its strength depends on the gesture.

| Gesture | Wave response |
| --- | --- |
| Pointer enter or leave | Faint crest at 0.18 on enter and 0.12 on leave |
| Quick click under 220 ms | Contact dip at 0.22 and one release crest at 0.82 |
| Hold and drag | Rolling dent at 0.78×, with a wake at 0.14 every 240 ms |
| Long-hold release | Settling crest at 0.36 |

Interactive labels and indicators ride the vertical cap travel
(`translate3d(0, topY, 0)` with subtle press scale) plus a composed,
oil-damped 3D hover tilt (`TRACK_ACTIVE` at `0.28s` / `0.90` damping, up to
`±3.75° / ±4.25°`, flattening smoothly on press and exhaling over `0.58s` on
leave). Within `52px`, magnetic proximity (`PROXIMITY_SPRING`) gently wakes
the glass rim before pointer entry. Never add horizontal label parallax or
full-width diagonal hover sheen sweeps.

## Tactile interactions beyond ripples

Ripples are only one gesture in the system. Every component family pairs its
surface plane with a restrained, hardware-grade physical interaction:

| Interaction | Surface & components | Physical feel |
| --- | --- | --- |
| **Liquid `smin` bridge** | `dock` (`Tabs`, segmented trays, active indicators) | Switching selection stretches the `raised` pill across the gap via smooth-minimum (`smin`) while the inner pigment core trails with brief inertia, then snaps cleanly into place. |
| **Magnetic detent snap & viscous scrub** | `recessed` track + `raised` bead (`Switch`, range sliders, steppers) | Dragging or toggling stretches the resin bead slightly across the midpoint before snapping into the opposite milled detent with a subtle settling crest (`0.36`). |
| **Momentum pull & rubber-band edges** | `floating` (`Dialog` drawers, `Toast`, `ScrollArea`) | Tracks touch 1:1 after `scrollTop === 0`, resists past resting stops with logarithmic `rubberBand(offset, dim, 0.55)`, and projects release velocity (`trailingSlope`) to dismiss or snap back. |
| **Shared-plane depth breathing** | `floating` overlays + `overlay` plane controls (`Dialog`, `Popover`, floating bars) | Overlays enter on `spring-engage` with a crisp `1px` top specular hairline while controls inside mount on the compositor's `overlay` plane above the frosted backdrop. |
| **Meniscus glide** | `ghost` (`Menu`, `Accordion`, `Disclosure`, `TreeList`, quiet actions) | Hovering or arrow-keying glides a clear-resin condensing meniscus smoothly from row to row on `spring-snap` instead of hard-blinking a flat gray box. |
