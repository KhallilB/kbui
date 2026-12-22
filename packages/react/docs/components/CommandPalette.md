# CommandPalette

Search pages and actions in a dialog and run one from the keyboard. Your app supplies the items, runs the choice and binds any global shortcut.

[All components](../../README.md#components) · [Usage](#usage) · [Examples](#more-examples) · [Reference](#reference) · [Live examples and accessibility](https://kbui.kcb.pro/storybook/?path=/docs/components-commandpalette--docs)

## Usage

kbui binds no shortcut. This example opens the palette from a button, or with Ctrl+K and ⌘K.

```tsx
import "@kb.ui/react/styles.css";
import { Button, CommandPalette, type CommandPaletteItem } from "@kb.ui/react";
import { useEffect, useState } from "react";

const items: CommandPaletteItem[] = [
  { value: "tasks", label: "Go to tasks" },
  { value: "new-task", label: "Create a task", keywords: ["add", "todo"] },
  { value: "export", label: "Export project data", description: "Download a CSV file" },
];

export function Example() {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState("");

  useEffect(() => {
    function toggle(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      if (!event.repeat) setOpen((value) => !value);
    }
    document.addEventListener("keydown", toggle);
    return () => document.removeEventListener("keydown", toggle);
  }, []);

  return (
    <>
      <CommandPalette
        items={items}
        open={open}
        onOpenChange={setOpen}
        onSelect={(item) => setChosen(item.label)}
        trigger={<Button>Search project</Button>}
      />
      <p role="status">{chosen}</p>
    </>
  );
}
```

The search field takes focus when the palette opens and keeps it, even when someone clicks elsewhere in the panel. Up and Down move the active item and wrap; Home and End go to the first and last. The first enabled match is active after every query change. If your app adds, removes or reorders `items` while the palette is open, the same item stays active for as long as it still matches. Enter or a click calls `onSelect` once, then closes. Escape closes on the first press. Focus returns to where it was, and the query starts empty next time.

By default every word you type must appear in the label, description or keywords, ignoring case and accents. Items keep your order. `filter` replaces that rule.

`disabled` items stay visible, but the keyboard skips them and they cannot be chosen.

Set `--kb-command-palette-width` and `--kb-command-palette-max-height` to resize the panel. It is opaque, unlike other dialogs, so the text stays readable over any page.

On a phone the on-screen keyboard can cover the lower rows. Typing more words brings the match up, and closing the keyboard shows the whole list.

Give adjacent items the same `group` to share a heading. Filtering keeps your order and groups adjacent matches. Blank names leave items ungrouped.

Use `hint` for a shortcut your app already handles. Supply `keys` for the key caps, a spoken `label` for symbols and a `shortcut` string for `aria-keyshortcuts`. For example, `hint: { keys: ["⌘", "E"], label: "Command E", shortcut: "Meta+E" }` describes Command-E.

While `loading` is set, people can still run the items you pass. Pass an empty list if earlier results no longer apply. Put short instructions in `footer` and keep controls outside it so focus stays in the field.

## More examples

- [Grouped](https://kbui.kcb.pro/storybook/?path=/story/components-commandpalette--grouped) shows headings, shortcut hints and a footer.
- [Loading](https://kbui.kcb.pro/storybook/?path=/story/components-commandpalette--loading) announces a pending search.
- [Descriptions and icons](https://kbui.kcb.pro/storybook/?path=/story/components-commandpalette--descriptions-and-icons) shows two-line items and a long label.
- [Controlled with a shortcut](https://kbui.kcb.pro/storybook/?path=/story/components-commandpalette--controlled-with-shortcut) opens from Ctrl+K or ⌘K.
- [Custom filter](https://kbui.kcb.pro/storybook/?path=/story/components-commandpalette--custom-filter) matches the start of each id.
- [Empty](https://kbui.kcb.pro/storybook/?path=/story/components-commandpalette--empty) replaces the no-match message.
- [Long list](https://kbui.kcb.pro/storybook/?path=/story/components-commandpalette--long-list) scrolls the list under a field that stays put.
- [Disabled items](https://kbui.kcb.pro/storybook/?path=/story/components-commandpalette--disabled-items) skips unavailable actions.

## Reference

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `items` | `readonly CommandPaletteItem[]` | required | Pages and actions, shown in this order |
| `onSelect` | `(item: CommandPaletteItem) => void` | required | Called with the chosen item just before closing |
| `open` | `boolean` | unset | Controlled open state |
| `defaultOpen` | `boolean` | `false` | Initial state when uncontrolled |
| `onOpenChange` | `(open: boolean) => void` | unset | Called when the palette asks to open or close |
| `trigger` | `ReactElement` | unset | Button that opens the palette, such as `Button` |
| `label` | `string` | `"Command palette"` | Accessible name of the dialog, field and list |
| `placeholder` | `string` | `"Search pages and actions"` | Hint in the empty field |
| `filter` | `(item: CommandPaletteItem, query: string) => boolean` | word match | Called for every item, including with an empty query |
| `emptyMessage` | `ReactNode` | `"No results"` | Shown and announced politely when nothing matches |
| `loading` | `boolean` or `string` | unset | Shows a spinner and announces “Loading” or your text instead of the empty message |
| `footer` | `ReactNode` | unset | Non-interactive guidance below the list |
| `closeLabel` | `string` | `"Close"` | Name of the close button offered to screen readers |
| `container` | Dialog portal target | `document.body` | Keeps a nested theme around the popup |
| `className` | `string` | unset | Added to the dialog surface |
| `classNames` | `Partial<Record<CommandPaletteSlot, string>>` | unset | `backdrop`, `field`, `input`, `list`, `item`, `icon`, `label`, `description`, `group`, `heading`, `hint`, `empty`, `footer` |
| `ref` | `Ref<HTMLInputElement>` | unset | The search field |

`CommandPaletteItem` has `value` (unique id) and `label`, with optional `group`, `hint`, `description`, `icon` (decorative), `keywords` and `disabled`.

## Related components

Use [`Combobox`](Combobox.md) to choose a form value, [`Menu`](Menu.md) for a few actions on one control and [`Dialog`](Dialog.md) for a task with its own content.
