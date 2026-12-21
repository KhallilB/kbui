# Kbd

Show a keyboard shortcut beside the action it triggers. Your app handles the shortcut and provides a visible way to run the same action.

[All components](../../README.md#components) · [Usage](#usage) · [Examples](#more-examples) · [Reference](#reference) · [Live examples and accessibility](https://kbui.kcb.pro/storybook/?path=/docs/components-kbd--docs)

## Usage

```tsx
import "@kb.ui/react/styles.css";
import { Kbd } from "@kb.ui/react";

export function Example() {
  return <p>Open search with <Kbd keys={["Ctrl", "K"]} label="Control K" />.</p>;
}
```

## More examples

- [Symbols](https://kbui.kcb.pro/storybook/?path=/story/components-kbd--symbols) gives the Command symbol a spoken name.
- [Small](https://kbui.kcb.pro/storybook/?path=/story/components-kbd--small) shows one compact key.

## Reference

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `keys` | `readonly string[]` | required | One visible key cap per entry, in order |
| `label` | `string` | Keys joined with ` + ` | Supply a localized spoken phrase for symbols or abbreviations |
| `size` | `sm` / `md` | `md` | Changes the size of all keys |
| `classNames` | `{ key?: string }` | unset | Adds a class to each visual key cap |

Native props and the ref go to the outer `<kbd>`. A visually hidden span contains the spoken phrase. Each inner `<kbd>` is hidden from assistive technology. Check with a screen reader that you hear the shortcut once and that Tab skips the hint.

## Related components

Use [`Code`](Code.md) for a literal command and [`Button`](Button.md) to run an action.
