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

Interactive labels and indicators ride only the vertical cap travel
(`translate3d(0, topY, 0)` with subtle press scale). Never add horizontal
label parallax or full-width diagonal hover sheen sweeps.
