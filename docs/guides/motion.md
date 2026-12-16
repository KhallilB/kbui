# Motion

Use a motion duration and easing together for transitions that respond to a
user action. Put optional motion inside `prefers-reduced-motion: no-preference`
so the same state change is immediate when the visitor asks for less motion.

## Choose an easing

| Easing | Use it for |
| --- | --- |
| `--kb-motion-easing-standard` | Everyday state changes |
| `--kb-motion-easing-enter` and `--kb-motion-easing-exit` | Entering and leaving |
| `--kb-motion-easing-smooth` | Theme changes and gradual fades |
| `--kb-motion-easing-press` | A fast press with no overshoot |
| `--kb-motion-easing-settle` | A release or return with a small overshoot |

Pair press with `--kb-motion-duration-fast` and start with
`--kb-motion-duration-base` for settle. Keep transitions to the properties that
communicate the change. For color and opacity, use a regular easing so the
property stays within its intended range.

```css
@media (prefers-reduced-motion: no-preference) {
  .my-control {
    transition: transform var(--kb-motion-duration-base) var(--kb-motion-easing-settle);
  }

  .my-control:active {
    transition-timing-function: var(--kb-motion-easing-press);
    transition-duration: var(--kb-motion-duration-fast);
  }
}
```

With the kbui CSS bundle, `press` and `settle` use the
`--kb-motion-easing-spring-press` and `--kb-motion-easing-spring-settle` curves
where the browser supports `linear()`. They use `standard` and `enter`
respectively in older browsers. If you import only the tokens package, set a
regular easing first and use the raw spring token inside
`@supports (transition-timing-function: linear(0, 1))`.

Keep focus, selected, checked and error states understandable when a
transition is skipped. In forced colors, use visible borders or outlines for
state changes that normally depend on a shadow. Timing alone should never
carry the state.
