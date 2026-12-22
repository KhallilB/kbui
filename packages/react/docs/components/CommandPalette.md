# CommandPalette

Describe when to use CommandPalette and what caller-owned content or state it expects.

[All components](../../README.md#components) · [Usage](#usage) · [Examples](#more-examples) · [Reference](#reference) · [Live examples and accessibility](https://kbui.kcb.pro/storybook/?path=/docs/components-commandpalette--docs)

## Usage

```tsx
import "@kb.ui/react/styles.css";
import { CommandPalette } from "@kb.ui/react";

export function Example() {
  return <CommandPalette>Content</CommandPalette>;
}
```

## More examples

- [Default](https://kbui.kcb.pro/storybook/?path=/story/components-commandpalette--default): Primary component state.

## Reference

| Prop       | Type        | Default | Notes                    |
| ---------- | ----------- | ------- | ------------------------ |
| `children` | `ReactNode` | unset   | Visible CommandPalette content |

Native element props pass through. Document confirmed keyboard, focus, and naming behavior in `apps/storybook/catalog/component-guides.ts` and `apps/storybook/catalog/accessibility-guides.ts` after implementation.

## Related components

Link nearby components and explain when to choose each.
