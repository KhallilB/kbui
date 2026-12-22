# Motion

Pair a spring duration with its easing when you want a control to respond to
touch. Keep optional motion inside `prefers-reduced-motion: no-preference`
so the same state change is immediate when the visitor asks for less motion.

## CSS spring curves

The spring model uses **response** to set how quickly the spring reacts and
**damping** to control how much it overshoots. Each CSS curve samples the
exact damped-spring solution at 17 evenly spaced points across its duration.
The browser plays those samples through `linear()`. The React motion kernel
below steps the same solution, so JavaScript and CSS motion agree.

| Spring | Duration | Use |
| --- | ---: | --- |
| `spring-engage` | 360 ms | Lift as the pointer enters |
| `spring-press` | 320 ms | Compress on press |
| `spring-exhale` | 640 ms | Settle after the pointer leaves |
| `spring-snap` | 400 ms | Return with a firmer stop |
| `spring-settle` | 480 ms | Release with a visible overshoot |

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
The [surface baseline](surfaces.md) scales lift, wave energy and dispersion via
`data-kb-depth` (`subtle`, `standard`, `expressive`), and disables lift and
transitions under reduced motion, in forced colors and in `data-kb-depth="off"`
regions.

## Springs in JavaScript

`@kb.ui/react/motion` exposes the spring and gesture physics that kbui
surfaces use. Import it when a value must animate in JavaScript, for example
to follow a drag or drive a canvas. The entry point has no CSS and no
dependency beyond React, and it does nothing at import time.

| Export | Purpose |
| --- | --- |
| `SPRINGS` | `press`, `engage`, `snap`, `settle` and `exhale` presets: token name, duration, response, damping and frequency |
| `stepSpring` | Pure, frame-rate independent step from one `{ value, velocity, settled }` state to the next |
| `useSpringValue` | React value that springs toward a target and keeps its velocity when the target changes |
| `usePointerLight` | Smoothed pointer position across an element, from `0` to `1` on each axis |
| `usePrefersReducedMotion` | `true` under `prefers-reduced-motion: reduce` or `forced-colors: active` |
| `tune`, `createSpring`, `setSpringTuning`, `advanceSprings` | Mutable springs for loops that move several values at once |
| `startGesture`, `trailingSlope`, `rubberBand`, `hitTest` | Axis-locked drags, release velocity, overscroll resistance and forgiving hit areas |

```tsx
import { usePointerLight, useSpringValue } from "@kb.ui/react/motion";
import { useRef } from "react";

export function Tile() {
  const ref = useRef<HTMLDivElement>(null);
  const light = usePointerLight(ref);
  const lift = useSpringValue(light.active ? 1 : 0, "engage");
  return (
    <div
      ref={ref}
      {...light.handlers}
      style={{
        translate: `0 ${-2 * lift}px`,
        backgroundPosition: `${light.x * 100}% ${light.y * 100}%`,
      }}
    />
  );
}
```

`useSpringValue` takes a preset name or any `{ response, damping }` pair and
defaults to `engage`. Both hooks request animation frames only while a spring
is moving. Under reduced motion or forced colors, `useSpringValue` jumps to
its target and `usePointerLight` stays at the center. `stepSpring` clamps each
frame to 100 ms, so a stalled tab does not jump. Pass `reducedMotion` to make
it settle at once.

```ts
import { SPRINGS, stepSpring, type SpringState } from "@kb.ui/react/motion";

let state: SpringState = { value: 0, velocity: 0, settled: false };
function frame(seconds: number) {
  state = stepSpring(state, 1, SPRINGS.snap, seconds);
  return !state.settled;
}
```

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
| **Liquid `smin` bridge** | `dock` (`Tabs` pill indicator) | Switching selection stretches the `raised` pill across the gap via smooth-minimum (`smin`) while the inner pigment core trails with brief inertia, then snaps cleanly into place. |
| **Magnetic detent snap & viscous scrub** | `recessed` track + `raised` bead (`Switch`) | Dragging or toggling stretches the resin bead slightly across the midpoint before snapping into the opposite milled detent with a subtle settling crest (`0.36`). |
| **Momentum pull & rubber-band edges** | `floating` (`Dialog` drawers, `Toast`) | Tracks touch 1:1 after `scrollTop === 0`, resists past resting stops with logarithmic `rubberBand(offset, dim, 0.55)`, and projects release velocity to dismiss or snap back. |
| **Shared-plane depth breathing** | `floating` overlays + `overlay` plane controls (`Dialog`, `Popover`, `Menu`, `Toast`, `Tooltip`) | Overlays enter on `spring-engage` with a crisp `1px` top specular hairline while controls inside mount on the compositor's `overlay` plane above the frosted backdrop. |
| **Condensing meniscus** | `ghost` (`Button` ghost, `Accordion`, `Disclosure`, `CopyableText`, `Link`, `Menu` rows) | Hovering or focusing condenses a clear-resin meniscus around the pointer and exhales over `0.48s` instead of hard-blinking a flat gray box. |
