# Textarea

Use `Textarea` for multiline notes, summaries, or configuration payloads. It pairs a native `textarea` with a persistent label, optional help text, and validation feedback.

[All components](../../README.md#components) · [Usage](#usage) · [Examples](#more-examples) · [Reference](#reference) · [Live examples and accessibility](https://kbui.kcb.pro/storybook/?path=/docs/components-textarea--docs)

## Usage

```tsx
import "@kb.ui/react/styles.css";
import { Textarea } from "@kb.ui/react";

export function Example() {
  return (
    <Textarea
      label="Review notes"
      name="notes"
      rows={5}
      description="Explain what needs attention."
    />
  );
}
```

## Chat and reply composers

```tsx
import "@kb.ui/react/styles.css";
import { Button, Inline, Kbd, Stack, Text, Textarea } from "@kb.ui/react";
import { useId, useRef, useState } from "react";

export function Composer({ send }: { send: (message: string) => void }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const field = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  return (
    <Stack
      as="form"
      gap="sm"
      onSubmit={(event) => {
        event.preventDefault();
        field.current?.focus();
        if (!draft.trim()) return setError("Write a reply before sending.");
        send(draft.trim());
        setDraft("");
      }}
    >
      <Textarea
        ref={field}
        label="Reply"
        aria-describedby={hintId}
        rows={2}
        autoGrow
        maxRows={6}
        value={draft}
        error={error}
        onValueChange={(value) => {
          setDraft(value);
          setError(undefined);
        }}
        onSubmitShortcut={(_, event) => event.currentTarget.form?.requestSubmit()}
      />
      <Inline justify="between">
        <Text id={hintId} size="sm" tone="muted">
          <Kbd size="sm" keys={["⌘", "Enter"]} label="Command Enter" /> or{" "}
          <Kbd size="sm" keys={["Ctrl", "Enter"]} label="Control Enter" /> to send
        </Text>
        <Button type="submit">Send reply</Button>
      </Inline>
      <Text className="kb-sr-only" role="status">
        {error}
      </Text>
    </Stack>
  );
}
```

`onSubmitShortcut(value, event)` fires on Command+Enter on Apple platforms and Control+Enter elsewhere. It stays silent during IME composition, on key repeat, when the control is disabled or read-only, and when your `onKeyDown` calls `preventDefault()`. Enter and Shift+Enter still insert newlines. Keep a visible send button: the shortcut is a convenience, and empty values are yours to reject.

With `autoGrow`, `rows` is the floor and `maxRows` the cap: the control is never shorter than `rows`, grows with its content up to `maxRows`, then scrolls. A `maxRows` below `rows` counts as `rows`; without it there is no cap. Drag resizing (`resize`) and `--kb-textarea-min-height` do not apply, and a `style.height` or `style.blockSize` you set replaces the measured height, still within those row bounds. Browsers without CSS `field-sizing` are measured in script, so server-rendered content grows once hydrated; assigning `ref.current.value` directly is not observed there.

## More examples

- [Validation feedback](https://kbui.kcb.pro/storybook/?path=/story/components-textarea--with-error): Associate an error with multiline input.
- [Auto-growing input](https://kbui.kcb.pro/storybook/?path=/story/components-textarea--auto-grow): Grow with content up to a row cap.
- [Reply composer](https://kbui.kcb.pro/storybook/?path=/story/components-textarea--composer): Send with a button or Command/Control+Enter.
- [User resizing](https://kbui.kcb.pro/storybook/?path=/story/components-textarea--resize-modes): Compare allowed resize directions.

## Reference

| Prop               | Type                                                                 | Default       | Notes                                                      |
| ------------------ | -------------------------------------------------------------------- | ------------- | ---------------------------------------------------------- |
| `label`            | `string`                                                             | required      | Visible field label and accessible name                    |
| `visuallyHidden`   | `boolean`                                                            | `false`       | Hides the label visually while keeping its accessible name |
| `description`      | `string`                                                             | unset         | Supporting help text below the control                     |
| `error`            | `string`                                                             | unset         | Validation message; marks the control invalid              |
| `rows`             | `number`                                                             | `4`           | Initial visible line count on the native `textarea`        |
| `resize`           | `"vertical" \| "none" \| "both"`                                     | `"vertical"`  | Controls user drag-resizing axis                           |
| `autoGrow`         | `boolean`                                                            | `false`       | Grows with content, never below `rows`; disables `resize`  |
| `maxRows`          | `number`                                                             | unset         | Row cap for `autoGrow`; never below `rows`                 |
| `onSubmitShortcut` | `(value: string, event: KeyboardEvent<HTMLTextAreaElement>) => void` | unset         | Called when the submit shortcut is pressed                 |
| `submitShortcut`   | `"mod+enter"`                                                        | `"mod+enter"` | Key combination for `onSubmitShortcut`                     |
| `onValueChange`    | `(value: string) => void`                                            | unset         | Called with the next string value on change                |
| `classNames`       | `ClassNames<"label" \| "control" \| "description" \| "error">`       | unset         | Classes for inner parts                                    |

Other native `textarea` props (`value`, `defaultValue`, `onChange`, `placeholder`, `disabled`, `readOnly`, `required`, `name`, `form`, `ref`) pass through to the `<textarea>` element. `onSubmitShortcut` sets `aria-keyshortcuts` to the combination for the reader's platform; without it your own value passes through. Adjust padding with `--kb-textarea-padding-block` and `--kb-textarea-padding-inline`, and the minimum height without `autoGrow` with `--kb-textarea-min-height`.

## Related components

Use [`Input`](Input.md) for a single-line value and [`Fieldset`](Fieldset.md) to group related answers.
