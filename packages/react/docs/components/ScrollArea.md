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

- [Watch a deploy log](https://kbui.kcb.pro/storybook/?path=/story/components-scrollarea--deploy-log): Scroll up to read while lines arrive, then jump back.
- [Keyboard scrolling](https://kbui.kcb.pro/storybook/?path=/story/components-scrollarea--default): Focus the named scrolling region and try the keyboard.

## Follow new content

Set `stickToBottom` for logs and transcripts. The region starts at the bottom and follows new content until the reader scrolls up. It follows again when they return to the bottom. Following never moves focus, and scrolling is instant under reduced motion or forced colors, and while content arrives faster than it can glide.

`ScrollArea` renders no button. Build one from `onStickChange` and float it over the log, so showing it moves nothing. To return to the bottom, scroll the labelled region inside the root ref; following resumes by itself.

```tsx
import "@kb.ui/react/styles.css";
import { Button, ScrollArea } from "@kb.ui/react";
import { useRef, useState } from "react";
import "./live-log.css";

export function LiveLog({ lines }: { lines: { id: string; text: string }[] }) {
  const root = useRef<HTMLDivElement>(null);
  const jump = useRef<HTMLButtonElement>(null);
  // Id of the last line when the reader scrolled up; `null` while following.
  const [seen, setSeen] = useState<string | null>(null);
  // Counts lines still in the log, so a capped log never promises more than it holds.
  const added = seen === null ? 0 : lines.length - 1 - lines.findIndex((line) => line.id === seen);
  const region = () => root.current?.querySelector<HTMLElement>('[role="region"]');

  function jumpToLatest() {
    const log = region();
    if (!log) return;
    log.scrollTop = log.scrollHeight;
    // The button unmounts, so keep focus in the log.
    log.focus({ preventScroll: true });
  }
  function onStickChange(stuck: boolean) {
    // Scrolling back by hand removes a focused button too.
    if (stuck && document.activeElement === jump.current) region()?.focus({ preventScroll: true });
    setSeen(stuck ? null : (lines[lines.length - 1]?.id ?? null));
  }

  return (
    <div className="live-log">
      <ScrollArea
        ref={root}
        label="Live log"
        maxHeight="12rem"
        stickToBottom
        onStickChange={onStickChange}
      >
        {lines.map((line) => (
          <p key={line.id}>{line.text}</p>
        ))}
      </ScrollArea>
      {seen === null ? null : (
        <div className="live-log-jump" data-kb-surface="floating" data-kb-renderer="css">
          <Button ref={jump} size="sm" variant="ghost" onClick={jumpToLatest}>
            Jump to latest{added > 0 ? ` (${added} new)` : ""}
          </Button>
        </div>
      )}
    </div>
  );
}
```

```css
/* live-log.css */
.live-log {
  position: relative;
}
.live-log-jump {
  position: absolute;
  inset-block-end: var(--kb-space-2);
  inset-inline: var(--kb-space-4);
  inline-size: fit-content;
  margin-inline: auto;
  border-radius: var(--kb-button-radius);
}
@media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
  .live-log-jump {
    animation: live-log-jump-in
      calc(var(--kb-motion-duration-spring-engage) * var(--kb-surface-depth-motion))
      var(--kb-motion-easing-enter);
  }
  @supports (animation-timing-function: linear(0, 1)) {
    .live-log-jump {
      animation-timing-function: var(--kb-motion-easing-spring-engage);
    }
  }
}
@keyframes live-log-jump-in {
  from {
    opacity: 0;
    translate: 0 var(--kb-space-2);
  }
}
/* The button draws its own system border. */
@media (forced-colors: active) {
  .live-log-jump {
    border: 0;
  }
}
```

Keep the count in the button rather than a live region, so a busy log stays quiet. Announce outcomes, such as a finished deploy, with [`Status`](Status.md) and `live`.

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
