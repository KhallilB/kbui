# ScrollArea

Keep logs, activity, or other long content inside a height cap. Let ordinary page content scroll with the page when a separate region is unnecessary.

[All components](../../README.md#components) · [Usage](#usage) · [Examples](#more-examples) · [Reference](#reference) · [Live examples and accessibility](https://kbui.kcb.pro/storybook/?path=/docs/components-scrollarea--docs)

## Usage

```tsx
import "@kb.ui/react/styles.css";
import { ScrollArea } from "@kb.ui/react";

export function Example() {
  return (
    <ScrollArea label="Activity log" maxHeight="12rem">
      <p>Project created.</p>
      <p>Review requested.</p>
    </ScrollArea>
  );
}
```

## More examples

- [Follow a live log](https://kbui.kcb.pro/storybook/?path=/story/components-scrollarea--stick-to-bottom): Append lines, scroll up to read, then jump back.
- [Keyboard scrolling](https://kbui.kcb.pro/storybook/?path=/story/components-scrollarea--default): Focus the named scrolling region and try the keyboard.

## Follow new content

Set `stickToBottom` for logs and transcripts. The region starts at the bottom and follows new content until the reader scrolls up. It follows again when they return to the bottom. Following never moves focus, and scrolling is instant under reduced motion or forced colors, and while content arrives faster than it can glide.

`ScrollArea` renders no button. Build one from `onStickChange`. To return to the bottom, scroll the labelled region inside the root ref; following resumes by itself.

```tsx
import "@kb.ui/react/styles.css";
import { Button, ScrollArea } from "@kb.ui/react";
import { useRef, useState } from "react";

export function LiveLog({ lines }: { lines: { id: string; text: string }[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(true);

  function jumpToLatest() {
    const region = root.current?.querySelector<HTMLElement>('[role="region"]');
    if (!region) return;
    region.scrollTop = region.scrollHeight;
    // The button unmounts, so keep focus in the log.
    region.focus({ preventScroll: true });
  }

  return (
    <>
      <ScrollArea
        ref={root}
        label="Live log"
        maxHeight="12rem"
        stickToBottom
        onStickChange={setStuck}
      >
        {lines.map((line) => (
          <p key={line.id}>{line.text}</p>
        ))}
      </ScrollArea>
      {stuck ? null : <Button onClick={jumpToLatest}>Jump to latest</Button>}
    </>
  );
}
```

## Reference

| Prop            | Type                       | Default  | Notes                                                       |
| --------------- | -------------------------- | -------- | ----------------------------------------------------------- |
| `label`         | `string`                   | required | Accessible name of the focusable scrolling region           |
| `children`      | `ReactNode`                | required | Content inside the viewport                                 |
| `maxHeight`     | CSS length string          | unset    | Height cap, such as 12rem; longer content scrolls           |
| `classNames`    | keyed classes              | unset    | Style viewport, scrollbar, or thumb                         |
| `stickToBottom` | boolean                    | `false`  | Keep the newest content in view until the reader scrolls up |
| `onStickChange` | `(stuck: boolean) => void` | unset    | Called when following stops or resumes, not on mount        |

Tab reaches the viewport so keyboard users can scroll it. Keep the focus indicator visible and give the region a specific name such as Build output.

## Related components

Use [`Panel`](Panel.md) to group the scrolling content with its heading and actions.
