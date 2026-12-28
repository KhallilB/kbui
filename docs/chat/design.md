# KB Chat: Design

How KB Chat looks, moves and handles long text. [Architecture](architecture.md) owns the packages, data model and safety rules. This page owns what a person sees and does.

**Status:** agreed, not built yet. The numbers come from an interactive prototype. Its behavior and layout checks ran in Chromium and WebKit. Its axe, reduced-motion and zoom checks ran in Chromium only, with zoom simulated by a narrow viewport, and forced colors was only looked at. Nobody has tried it with a screen reader, a real input method editor, Firefox, browser zoom or a physical phone. Check those before a release relies on them.

## The idea

Someone supervises an agent beside real work. They glance over, read, decide and go back. The page has to answer one question without a re-read: **was this checked, against which revision, and is that still where I am?**

Three choices follow:

1. **Coverage has a length.** A ruler shows how far the checks reach and where you are now. What the checks have not reached is the gap between them.
2. **It reads like an interview.** Questions in strong ink, answers in regular, a hairline between exchanges. No bubbles.
3. **Only the evidence is unusual.** The composer, buttons, disclosures and Back all work the way people expect.

`--kb-font-mono` means identity: a revision, commit or file you can go and find. Everything else uses `--kb-font-sans`. Materials follow [surfaces](../guides/surfaces.md): matte for reading, wells for input, resin for touch, frosted glass for overlays.

## Coverage ruler

A bar shows how far the checks reach. An index line shows the current revision.

| State | What it looks like |
| --- | --- |
| Checks cover this revision | The bar meets the index |
| Checks are behind | The index has moved on. The gap is hatched in `--kb-color-warning` |
| Recheck finished | The bar grows across the gap to meet the index |
| Decision received | A light runs along the bar until the host confirms |
| Failed on this revision | The bar meets the index in `--kb-color-danger` |
| Coverage unknown | No bar |

- The host passes `revisions`, oldest first, because the chat can't sort opaque revisions.
- The bar ends at the oldest revision any check covers, so it never claims more than the weakest check. With no checks, or when any check's revision is unknown, there is no bar.
- A running check does not move the bar. It stays at its last finished position until the result arrives.
- Without the list, or when the current or covered revision is not in it, there is no ruler and the words carry the facts alone.
- The ruler is hidden from assistive technology. The same facts are always in the text beside it.
- In evidence marks, **outcome picks the glyph and freshness picks the fill**: solid for fresh, hollow for stale, dotted for unknown. Words say both.

## Action rows

Rows end at the bottom right with the main button last, as in kbui's dialogs, panels and callouts. Tab order matches what you see. When several states apply, the first match wins.

| State | Buttons, in order |
| --- | --- |
| Drifted: the review's base is not the current revision, or either is unknown | Reject, Apply (off), Recheck, **Compare** |
| A check failed on this revision | Reject, Apply (off), Recheck, **Inspect** |
| A check is running | Reject, Apply (off), **Recheck** (off) |
| A check is missing, stale or unknown | Reject, Apply (off), **Recheck** |
| Ready: every check is fresh and passed | Reject, **Apply** |

- "Apply" stands for the host's `onApprove` button. Pressing it asks for the change; only the host's receipt says "Applied".
- Inspect calls `onInspect` with the failed check.
- A receipt of received, applied or rejected replaces the row. After a conflict or failure the row comes back, by the same rules. If the host does not answer in time, `Check status` comes before any retry.
- The bold button is the primary one. A button the host has no callback for is left out and the rest keep their order. If the missing one was primary, the last button that is on becomes primary, but never Reject.
- A host that passes no checks at all gets drift only: Apply stays on while the revision is current. An empty result from a host that does run checks still counts as no proof.
- New buttons join after Apply, so no button ever passes another.
- The reason Apply is off sits above the row.
- kbui stacks form buttons below 30rem. Chat keeps one row, because four stacked buttons push the evidence out of view.

## Layouts

The chat reacts to its own width, never the window's. Wide starts at 760px. Touch is a switch the host sets, and it always uses the narrow arrangement.

| Layout | Thread | Review card | Evidence |
| --- | --- | --- | --- |
| **Narrow** | One column | Stacked | Replaces the thread, with Back |
| **Wide** | Question on the left, its answer on the right | Spans both columns, change beside checks | Opens beside the thread, which keeps two columns only if it still has 43.5rem |
| **Touch** (`touch`) | One column | Stacked, buttons fill one row | Takes the chat's whole space, with Back |

The host says what each item is with `getRole`: `question`, `answer` or `other`. Only questions and answers share a row; everything else spans both columns. Without `getRole`, the thread stays in one column at every width.

In Wide, evidence takes the space left beside a 33rem thread, from 20rem to 40rem.

**Wide.** The review card puts the change beside its checks once it is 41rem wide. Extra space goes to structure, not longer lines. Answers keep one line length (`--kb-chat-answer: 30rem`) at every wide size, so changing the width never re-wraps what you are reading. The question stays beside a long answer as you read down it.

**Touch.** The host decides, because width alone can't tell a phone from a narrow sidebar.

- Every target is at least 44px.
- The host sizes the chat to the space above the keyboard. The chat treats that as a smaller view, never as scrolling up.
- A button acts on the first press, even while the keyboard is up.
- The keyboard stays up after sending and goes away when evidence opens.

**Filling a window.** A host can hide its own view and give the chat all the space. That button belongs to the host. The chat's part is to look right at that size: the thread centres at `--kb-chat-breadth: 58rem`, and evidence opens beside both columns when there is room. Your place, draft, open evidence and focus survive every layout change. Hosts should keep their view mounted, and keep the current revision on screen.

## Reading and scrolling

- The thread follows new content only for a reader at the end.
- **Your place is held.** After you scroll up, nothing that grows or folds can move you by more than 1px.
- Following starts again only when you scroll back down to the end, press `Jump to new replies`, or send.
- **A long answer waits at its first line.** When that line reaches the top, following stops, so you read from the start. A question just above it stays in view if it takes less than 40% of the view.
- The jump button hides when the end is already in view.
- Sending always brings you to your message.
- Escape closes open evidence. Focus returns as with Back, unless you are in the message field, where it stays.

## Long text

Two rules cover every case:

1. **Nothing long takes more than half the chat.** Past `--kb-chat-most: 50cqh`, text scrolls inside its own box. An answer's prose is the exception, because it is the conversation.
2. **What you wrote can fold. What you are asked to trust is never hidden without saying so.**

| What is long | What happens |
| --- | --- |
| A paste over 12 lines or 1,200 characters | Becomes a chip, such as "Pasted text, 64 lines", beside your words. You can read it, remove it or put it back in the message. In Narrow and Touch it opens as a half-height sheet under its message |
| Text you are typing | The field grows, then scrolls. Expand gives it half the chat. Send stays in view |
| Your sent message | Folds at 6 lines with `Show all 152 words`. Opening it does not move the page |
| The proposed change | Over 16 lines, shows 12 and `Show all 26 lines`. Apply stays close |
| Code in an answer | Scrolls both ways, up to half the chat, and copies in one click |
| A queued message | One line, plus a count of what is attached. It keeps its paste, files and target. Editing it puts its text before any draft, joins the pastes and files, and keeps the draft's own target if it has one |

KB Chat does not parse Markdown. The host renders its own answers through `renderItem`, and the stylesheet spaces plain headings, lists and code inside items whose role is `answer`. Text uses `--kb-text-body-size`, headings add `--kb-font-weight-strong`, and code uses `--kb-text-caption-size`. For code, use [`CodeBlock`](../guides/copyable-content.md).

### Keys in the message field

| Press | Result |
| --- | --- |
| Return | Sends. In the expanded field, adds a line |
| Shift Return | Adds a line |
| ⌘ Return or Ctrl Enter | Sends, at any size |
| ⌘Z and ⇧⌘Z, or Ctrl equivalents | Undo and redo, including a long paste |
| ⇧⌘V or Ctrl Shift V | Keeps a long paste as text in the field |
| Escape | Shrinks the expanded field. Words, cursor and focus stay |

None of these fire while a word is being composed. Text goes in at the cursor, and the cursor stays in view when the field changes size.

## Motion

**Cause, then meaning, then options.** Nothing moves that did not change. When the revision moves on:

| Beat | Starts | What happens |
| --- | --- | --- |
| Cause | 0ms | The index sets off. Apply turns off |
| Meaning | 80ms | The sentence changes. Marks turn hollow, down the list |
| Options | 160ms | Existing buttons slide left together and the reason appears |
| | 220ms | New buttons fade into the space |

The review card keeps its height throughout, because every version of a sentence already holds its space.

Easing names are short for `--kb-motion-easing-*`. A spring brings its own `--kb-motion-duration-spring-*`.

| Change | Duration | Easing | Travel | Reduced motion |
| --- | --- | --- | --- | --- |
| Turn arrives | 200ms | `easing-enter` | 8px up | 100ms fade |
| Streamed word | 140ms | `easing-enter` | none | none |
| Current-step shimmer | 1800ms loop | linear | one band | off; the step's words stay |
| Activity or message folds | 280ms | `easing-standard` | height | instant |
| Sentence swap | 100ms out, 180ms in | `easing-enter` | none | 100ms fade |
| Index moves | 400ms | `spring-snap` | one step | jumps |
| Bar grows | 640ms | `spring-exhale` | the gap | jumps |
| Buttons regroup | 360ms | `spring-engage` | measured | new buttons fade in place |
| Decision received | 1100ms loop | `easing-standard` | bar length | static tint |
| Applied | 320ms | `spring-press` | scale 0.94 to 1 | 100ms fade |
| Conflict | 380ms, once | `easing-standard` | 4px, decaying | border and words only |
| Return header | 360ms | `spring-engage` | 12px down | 100ms fade |
| Jump button | 240ms | `easing-standard` | 24px up | 100ms fade |
| Selection chip docks | 400ms | `spring-snap` | 12px | 100ms fade |
| Pre-flight card or mid-draft choice opens | 280ms | `easing-standard` | height | instant |
| Evidence, sheet or layout change | 280ms | `easing-standard` | 32px | 100ms fade |

- Rows stagger by 30ms and stop at the fourth, so the last starts within 90ms.
- Every duration is a `--kb-chat-*-duration` token and every distance a `--kb-chat-*-travel` token. Reduced motion changes the tokens. Components have no special case. The 100ms fades are a deliberate exception to kbui's immediate change: they show what was replaced without moving anything.
- A change can be interrupted. Regrouping measures where buttons are now, so a reversal never jumps.
- Forced colors use the reduced-motion values too. The bar, index and hatching stay, in system colors.

## Style contract

These join the attributes in [Architecture, section 5](architecture.md#5-shared-styles--data--dom-contract), so a non-React adapter gets the same result.

| Attribute | On | Values | Meaning |
| --- | --- | --- | --- |
| `data-layout` | Chat root | `wide`, `narrow` | Always `narrow` with touch |
| `data-touch` | Chat root | `true`, `false` | Touch layout |
| `data-pane` | Chat root | `open`, `closed` | Evidence or another detail view is open |
| `data-sheet` | Chat root and detail view | `true`, `false` | A paste is open as a half-height sheet |
| `data-role` | Thread item | `question`, `answer`, `other` | What the host says the item is |
| `data-tall` | Composer | `true`, `false` | The message field is expanded |
| `data-clamped` | Sent message text | `true`, `false` | Folded, or open |
| `data-open` | Any fold | `true`, `false` | The fold is open |
| `data-tone` | Ruler | `current`, `behind`, `failed` | Which color the bar and gap take. `data-receipt` drives the light |

| Custom property | Default | Set by |
| --- | --- | --- |
| `--kb-chat-answer` | `30rem` | Stylesheet, host may override |
| `--kb-chat-breadth` | `58rem` | Stylesheet, host may override |
| `--kb-chat-most` | `50cqh` | Stylesheet. The chat root is the size container |
| `--kb-chat-covered`, `--kb-chat-current` | 0 to 1 | Adapter, on the ruler |

Defaults sit in `:where(:root)`. A plain `:root` rule from the host wins, and parts used without `Chat.Root` still get them. There, `50cqh` measures the nearest size container, or the window if there is none.

## Accessibility

- A background update never moves focus. A focused Apply that turns off keeps focus, says why, and does nothing when pressed.
- Back returns focus to the button you left, and shows where it landed for mouse users too.
- Every fold is a button with `aria-expanded`. An open box that scrolls can be reached and scrolled by keyboard.
- Nothing is cut off sideways at 200% zoom or at 320px wide, and the composer stays in view.
- Status is always in words. Color, glyph and fill only repeat it.

## How to check it

Scroll position, layout and motion need a real browser. Unit tests in a simulated DOM cannot prove them. Run them in Chromium **and WebKit**: the prototype's worst scrolling faults appeared only in WebKit. Measure every frame during a change, not just the end state.
