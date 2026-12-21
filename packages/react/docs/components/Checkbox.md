# Checkbox

Use `Checkbox` when people can select options independently. It includes a label, help text, and error message. Pass `checked` and update it in `onCheckedChange`. Activating a mixed checkbox requests the checked state.

[All components](../../README.md#components) · [Usage](#usage) · [Examples](#more-examples) · [Reference](#reference) · [Live examples and accessibility](https://kbui.kcb.pro/storybook/?path=/docs/components-checkbox--docs)

The box sits flush when clear and rises when checked or mixed. Hovering or pressing the label moves the box while the text stays still. Reduced motion turns off the movement.

The built-in check draws in and retracts when you switch between clear and checked. A mixed box switches directly to the check. Custom indicators keep their own styling.

## Usage

```tsx
import "@kb.ui/react/styles.css";
import { Checkbox } from "@kb.ui/react";
import { useState } from "react";

export function Example() {
  const [checked, setChecked] = useState(false);
  return (
    <Checkbox
      label="Include archived projects"
      checked={checked}
      onCheckedChange={setChecked}
    />
  );
}
```

## More examples

- [Custom indicator](https://kbui.kcb.pro/storybook/?path=/story/components-checkbox--custom-indicator)
- [Partial selection](https://kbui.kcb.pro/storybook/?path=/story/components-checkbox--mixed): Show a partly selected group.
- [Validation feedback](https://kbui.kcb.pro/storybook/?path=/story/components-checkbox--invalid): Show an error for the choice.

## Reference

| Prop                          | Type                         | Default  | Notes                                                   |
| ----------------------------- | ---------------------------- | -------- | ------------------------------------------------------- |
| `label`                       | `string`                     | required | Visible accessible label                                |
| `checked`                     | `boolean`                    | required | Controlled native checked state                         |
| `onCheckedChange`             | `(checked: boolean) => void` | required | Next checked-state request                              |
| `indicator` | `ReactNode` | check or dash | Decorative replacement shown when checked or mixed. Use non-interactive content and distinguish mixed from checked. |
| `indeterminate`               | `boolean`                    | `false`  | Announces mixed state; activation requests checked      |
| `disabled` / `readOnly`       | `boolean`                    | `false`  | Block changes; disabled also leaves keyboard order      |
| `description` / `error`       | `string`                     |          | Associated helper and invalid-state text                |
| `visuallyHidden`              | `boolean`                    | `false`  | Hide label visually                                     |
| `controlClassName`            | `string`                     |          | Added to the native checkbox                            |
| `ref`                         | `Ref<HTMLInputElement>`      |          | Native checkbox, including form and indeterminate state |
| `name` / `value` / `required` | native `input` props           |          | Form serialization and validation                       |
| `className`                   | `string`                     |          | Root class                                              |

```tsx
<Checkbox
  label="Receive release updates"
  name="updates"
  checked={updates}
  onCheckedChange={setUpdates}
/>
```

Clicking the label or pressing Space calls `onCheckedChange`. The checkbox changes only when your app updates `checked`; otherwise its checked or mixed state stays as it was. Native input props are supported. `style` applies to the input, and CSS custom properties also reach the visible mark. Use `--kb-checkbox-size` to change its size. The root has `data-checked` and `data-indeterminate` when their respective props are true. In forced colors, the native checkbox and its focus outline remain visible.

## Related components

Use [`RadioGroup`](RadioGroup.md) for one visible choice and [`Switch`](Switch.md) for an immediate on/off setting.
