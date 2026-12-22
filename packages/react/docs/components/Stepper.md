# Stepper

Show where someone is in an ordered, multi-step task. Your app owns the current step and decides which steps can be visited.

[All components](../../README.md#components) · [Usage](#usage) · [Examples](#more-examples) · [Reference](#reference) · [Live examples and accessibility](https://kbui.kcb.pro/storybook/?path=/docs/components-stepper--docs)

## Usage

```tsx
import "@kb.ui/react/styles.css";
import { Stepper } from "@kb.ui/react";

export function Example() {
  return (
    <Stepper
      label="Account setup"
      current="profile"
      steps={[
        { id: "account", label: "Account", href: "#account" },
        { id: "profile", label: "Profile" },
        { id: "review", label: "Review" },
      ]}
    />
  );
}
```

Steps before `current` are complete and steps after it are upcoming. An unknown `current` id selects the first step, so one step is always current. An empty `steps` array renders nothing.

Upcoming steps are empty seats, and the current and completed steps are raised caps. When `current` changes, the track fills to the next step and the check mark draws in. The change is instant under reduced motion.

A step with `href` renders through `Link`, so [`Link.Provider`](Link.md#router-links) routes it with your router. A step without `href` is plain text.

The steps stack in a column and become one row from `48rem` of the component's own width. Keep a workflow to about seven steps: in a row, more than that leaves too little room for whole words.

## More examples

- [Move through steps](https://kbui.kcb.pro/storybook/?path=/story/components-stepper--move-through-steps) drives `current` from Back and Continue buttons.
- [Long labels](https://kbui.kcb.pro/storybook/?path=/story/components-stepper--long-labels) wraps six descriptive steps.
- [Custom indicators](https://kbui.kcb.pro/storybook/?path=/story/components-stepper--custom-indicators) replaces the numbers with icons.
- [Right to left](https://kbui.kcb.pro/storybook/?path=/story/components-stepper--right-to-left) mirrors the order and translates the state text.

## Reference

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `label` | `string` | required | Accessible name of the navigation landmark |
| `steps` | `readonly StepperStep[]` | required | `{ id, label, href?, indicator? }` in workflow order; ids are unique |
| `current` | `string` | required | Id of the current step |
| `stateLabels` | `{ complete?: string; current?: string; upcoming?: string }` | `Completed`, `Current step`, `Not started` | Hidden text that announces each state |
| `classNames` | `{ root?, list?, item?, step?, indicator?, number?, tick?, label?: string }` | unset | Adds a class to each part |

Native props and the ref go to the outer `<nav>`. An `indicator` replaces the check mark or step number and is hidden from assistive technology, so keep its meaning in the step `label`.

## Related components

Use [`Tabs`](Tabs.md) to switch between peer sections and [`Progress`](Progress.md) for one measured value.
