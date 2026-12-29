# KB Chat: Parts

The exact look and words of each part. [Design](design.md) owns behavior, layout rules and motion. [Architecture](architecture.md) owns data and packages. If this page disagrees with either, they win, and this page needs a fix.

**Status:** agreed, not built yet. Values come from the interactive prototype. Anything marked † was not in the prototype. It is defined here so nobody has to guess, and it has not been tried in a browser.

## How to read this page

- Sizes are `rem` unless they say px. `space-3` means `--kb-space-3`; colors, radii and text sizes are shortened the same way. `body`, `small`, `caption` and `h4` are `--kb-text-*-size`. `strong` and `medium` are `--kb-font-weight-*`.
- **A over B** in a padding means block, then inline.
- `{app}` is the host's name and `{noun}` its word for a revision, such as "commit". Revisions are always in mono: `{base}` is the one the review was made from, `{current}` the one the host is on, `{next}` the one a save would make, `{applied}` the one it did make, and `{rev}` the one a check ran on.
- Words are sentence case with typographic apostrophes. They are defaults, and a host can replace any of them to translate it.
- "Ghost", "secondary" and "primary" are kbui `Button` variants, at `md` unless noted.
- Hover, press and focus come from kbui. A plain button that chat draws itself, such as a row or a fold, takes `surface-ghost-bg-hover` and `color-fg` on hover. A focus ring is 2px of `color-ring`, 2px outside a control and 2px inside a scrolling box. Around the message well and the rule field it covers the border, at -1px.

## Shared pieces

| Piece | Look |
| --- | --- |
| Chat root | `color-bg`, `color-fg`, `body` on `text-leading-body`, `font-sans` |
| Identity text | `font-mono` at 0.93em, tabular numbers |
| Icon | 1em square, 1.6 stroke, round ends, drawn on a 16 grid |
| Hairline | 1px `material-soft-border` |
| Edge | 1px `color-border` |
| Text button, such as "Show all 26 lines" | `small`, `medium`, `color-muted`, at least 1.75 tall, pulled 0.25 left so its words line up. Hover: `color-fg` |
| Disclosure arrow | Points right when closed, turns 90° when open |
| Segmented choice | kbui `RadioGroup`, `segmented`, neutral. Items at least 2 tall, `small` |

**Check marks** are 1rem circles, or 0.875 in activity.

| | Fresh | Stale | Unknown |
| --- | --- | --- | --- |
| Passed | Solid `color-success`, tick cut out | Hollow `color-warning`, tick | Dotted `color-success`, tick |
| Failed | Solid `color-danger`, cross cut out | Hollow `color-warning`, cross | Dotted `color-danger`, cross |
| Running | Hollow `status-running`, clock hands | Same | Same |
| No result | Solid `color-muted`, question mark cut out | Hollow `color-warning`, question mark | Dotted `color-muted`, question mark |

Rings are 1.2 wide and glyphs 1.7. A dotted ring is 1.5 on, 2.5 off.

## Thread

| Item | Look |
| --- | --- |
| Thread | Padding `space-6` top, `space-8` bottom. Sides are `--kb-chat-gutter`: `space-6` in Wide, `space-4` in Narrow |
| Question | `body`, `strong`, tracking -0.008em, line height 1.45. Beside an answer it takes the answer's line height |
| Answer | `body`, regular |
| Between items | `space-4` |
| Before a question | `space-6`, a hairline, `space-6` |
| Two columns | From 43.5rem. The question takes what is left, the answer takes 30rem, `space-6` between. The hairline crosses both |
| Pinned question | Sticks `space-6` from the top |
| Other items | Span both columns |

**Host-rendered answers**

| Element | Look |
| --- | --- |
| Paragraph, list or code after anything | `space-3` above |
| Heading | `body`, `strong`. `space-6` above, `space-1` below |
| List | 1.5 indent, `space-2` between items, markers in `color-muted` |
| Code block | Edge, `radius-md`, recessed surface. `caption` mono on 1.75. Padding `space-1` top, `space-3` sides and bottom. Copy sits above the code at the right. The block, with Copy, stays within half the chat |

**Empty and waiting**

| State | Look and words |
| --- | --- |
| Empty | The host's line at `h4` on 1.4, balanced. Starters `space-5` below, at most 30rem wide: a full-width row each, at least 2.5 tall, `color-muted`, hairlines around. Hover: `color-fg` |
| Earlier messages | Centered ghost `sm` button: `Show earlier messages`, then `Loading` |
| Earlier messages failed † | The same button says `Couldn't load. Try again` |
| History loading † | Nothing for 400ms, then `Loading the conversation` centered, `small`, `color-muted`. Starters never show here |
| History failed † | `Couldn't load the conversation.` with a secondary `sm` `Try again` under it. The message field still works |

**Jump button.** A secondary button with a down arrow, `radius-full`, floating shadow, centered `space-3` above the composer.

| When | Words |
| --- | --- |
| Something arrived below | `Jump to new replies` |
| The newest thing is a review that needs you | `Jump to review` |
| Nothing new | `Jump to latest` |

It hides while a paste sheet is open or the message field is expanded.

## Sent message

| Piece | Look and words |
| --- | --- |
| Folded | 6 lines, then `Show all {n} words` or `Show less` |
| Chips | `space-2` below the words, `space-1` apart |
| Sending | `Sending`, `small`, `color-muted`, `space-2` below. The buttons keep their space, invisible |
| Not sent | `Not sent. It may be your connection or the app.` in `color-danger`. At the right: ghost `sm` `Edit`, then secondary `sm` `Send again` |
| Pre-flight choices | `You chose: {choice}, {choice}`, `small`, `color-muted` |

**Under an answer.** The row starts at the bottom edge of the answer and takes no space. Buttons are `caption`, `color-muted`, at least 1.5 tall, padding 0 over 0.375, `space-1` apart. Order: versions, `Copy`, `Try again`, `New chat from here`.

- Versions: a back arrow, `2 of 2`, a forward arrow. An arrow with nowhere to go is at half strength.
- Copy says `Copied` or `Couldn't copy` for 2 seconds, then `Copy`.
- `Try again` is off while a run is going or the chat is offline.
- Touch shows `More` on earlier answers. Pressing it shows the row in its place.

**Cut short.** One line, `small`, `color-muted`:

| Reason | Words |
| --- | --- |
| Stopped | `You stopped it here.` |
| Dropped | `The connection dropped here. The rest is missing.` |
| Failed † | `Something went wrong here. The rest is missing.` |

**New chat marker.** `small`, `color-muted` words, then a hairline that fills the row, then ghost `sm` `Go back`, `space-3` apart. After an answer it sits `space-8` below. No second hairline above the next question. The words are `New chat from this answer. The first one is unchanged.`, or `New chat with {n} words and {n} rules carried over. The first one is unchanged.`

## Activity

- The top line is a button: arrow, `space-2`, words. `small`, `color-muted`, at least 1.75 tall, `radius-md`.
- While it runs, the words are the current step and carry the shimmer: a band of `color-fg` through `color-muted`. The button is off, because the list is already open.
- Steps are at least 1.625 tall with a 0.875 mark, indented 1.375. A finished step's tick is `color-muted`, not green, because finishing a step proves nothing.
- A failed step † keeps its place with a solid `color-danger` cross. The folded line ends with `{n} failed`.
- Finished: the host's summary, such as `Read 6 files`. Stopped: `Stopped after {n} of {total}.`, or `Stopped after {n} steps.` when the host gives no total †. It adds `Nothing was changed.` only when the host confirms that.

## Review card

One card: ruler, heading, two sentences, the change, checks, reason, buttons. Edge, `radius-lg`, padding `space-4`, `material-surface-bg`, `small` on 1.5, `space-2` above and below.

| Piece | Look |
| --- | --- |
| Heading | `h4`, `strong`, `heading-tracking`, on 1.35. The subject sits at the right in `color-muted`. `space-3` above |
| Two sentences | `space-1` above, `space-3` below. The second is `strong`: `color-warning` when drifted, `color-danger` when a check failed, otherwise `color-fg` |
| Check row | A full-width button, at least 2 tall: mark, name, result at the right, arrow. The result is `color-muted`, `color-warning` when stale, `color-danger` for a fresh failure |
| Reason | `caption`, `color-muted` |
| Buttons | Right-aligned, `space-2` apart. Reject and anything off are ghost, the main one primary, the rest secondary |
| Border | Drifted and still undecided, or a conflict: 60% `color-warning` into `color-border`. Failed receipt †: the same with `color-danger`. Applied, rejected and superseded cards keep the plain border, even after the revision moves on |

When the thread area is at least 41rem wide, the card has two equal columns, `space-6` apart. The ruler and heading span both. Sentences and change sit left, checks right. The reason and buttons share the last row.

**Words**

| State | First sentence | Second sentence | Reason above the buttons |
| --- | --- | --- | --- |
| Ready | `Checks passed on {noun} {base}.` † | `That's the one you're looking at.` | `Saves as {noun} {next}.` Left out when the host doesn't know the next one † |
| Drifted | `Checks passed on {noun} {base}.` † | `You're looking at {current}.` | `Apply is off: nothing has checked {noun} {current}.` |
| Running | `Checking {noun} {current} now.` | `Results appear as they land.` | `Apply is off until {noun} {current} is checked.` |
| Failed check | `{Check} failed on {noun} {current}.` | The host's reason | `Apply is off: {check} fails on {noun} {current}.` |
| Missing check † | `Some checks haven't covered {noun} {current}.` | `Recheck runs them all.` | `Apply is off: a check hasn't covered {noun} {current}.` |
| Current unknown † | `Checked on {noun} {base}.` | `The current {noun} isn't known.` | `Apply is off: the current {noun} isn't known.` |
| Base unknown † | `This was made from an unknown {noun}.` | `You're looking at {current}.` | `Apply is off: it isn't known what this was made from.` |
| Decision sent | As Ready | `Waiting for {app} to save it.` | `You can keep working. This card updates itself.` |
| Overdue | As Ready | `{app} hasn't said if it saved.` | `It may have saved. Check before you try again.` |
| Applied | `Applied as {noun} {applied}.` | `The checks behind it covered {noun} {base}.` | `Decided on {noun} {base}.` |
| Rejected | `Rejected.` | `Nothing changed in {app}.` | `Decided on {noun} {base}.` |
| Conflict | `Not applied. {Noun} {current} got there first.` | `Nothing was overwritten.` | As Drifted |
| Failed † | `Not applied. {app} couldn't save it.` | The host's reason, or nothing | As the review's own state |
| Superseded † | `A newer proposal replaced this one.` | `Nothing was applied.` | None |

- With one check, `Checks passed` becomes its name, such as `Build passed` †. If any check had not passed on `{base}`, the sentence is `Checked on {noun} {base}.` If one is still running there, because the revision moved on during a recheck, it is `Checking {noun} {base}.` †
- **With no checks at all, no sentence may say something was checked.** The first sentence is `Made from {noun} {base}.`, a drifted reason is `Apply is off: this was made from an older {noun}.`, and an applied card's second sentence is `No checks ran on it.` †
- With both revisions unknown, the base's words win †.

**Check results:** `Passed on {rev}`, `Failed on {rev}`, `Checking {rev}`, `No result for {rev}`. A stale one starts `Stale,`, as in `Stale, passed on {rev}`. An unknown one is `Not known`.

**Receipts** take the buttons' place at the bottom right, `strong`, with the mark in the corner.

| Receipt | Words | Mark and color |
| --- | --- | --- |
| Unconfirmed | `Sending your decision` | Clock |
| Received | `Decision received` | Clock |
| Applied | `Applied` | Solid tick, `color-success` |
| Rejected | `Rejected` | Solid cross, `color-muted` |
| Superseded † | `Replaced` | Solid cross, `color-muted` |
| Overdue | One primary button: `Check status` | None |

**Conflict details** open under the sentences: `radius-md`, 10% `color-warning`, padding `space-2` over `space-3`. What clashed in bold, then `Yours {value}` and `Now {value}` side by side.

## Coverage ruler

| Piece | Look |
| --- | --- |
| Track | 12px tall, a 1px `color-border` base, and 5px ticks every 8px |
| Bar | 5px tall, 3px from the top |
| Gap | The same band, hatched at 115°: 2px `color-warning`, then 4px at 18% |
| Index | 2px of `color-fg`, 5px past the base, with a downward triangle on top, 8px wide and 5px tall |
| Labels | `caption`, mono, centered under each revision, `color-muted`. The current one is `color-fg` and adds `now`. The covered one adds `checked` when it is not current. Both words are sans, after the revision, and don't shift its center |

- **Bar color.** The first that applies:

| When | Bar |
| --- | --- |
| Overdue | `color-muted`, no light |
| Decision sent | `status-running`, with the light |
| Applied | `color-success`. It stays where the checks reached, and nothing after it is hatched † |
| Rejected or superseded | `color-muted` |
| A check failed on this revision | `color-danger` |
| A check is running (`data-outcome="running"`) | `status-running`, no light |
| Checks are behind | `color-muted` |
| Checks cover this revision | `color-success` |

- **After Apply** the current revision is the one you just made, so hatching it would warn you about your own change. Moving the bar there would claim checks that never ran.
- **Positions:** a revision at place *i*, from 0, of *n* sits at (*i* + 0.6) / (*n* − 0.1).
- **More than four revisions** †: only the covered and current ones are labeled. If those two would touch, only the current one is.
- **Without labels**, as in the return header and inbox rows, it is the track alone.

## Return header

Frosted glass over the thread, `space-3` from the top and lined up with it: edge, `popup-radius`, 90% `surface-floating-bg` with its blur and shadow, `small` on 1.4. A ruler without labels runs edge to edge along the top.

- First line: what changed, in the host's words. Second, in `color-muted`: `Your review needs another look.`
- First visit with a decision waiting †: only `A review needs you.`
- Buttons: secondary `sm` `Show me`, then a ghost icon button named `Dismiss`.
- Its name for assistive technology is `Since you left`, or `Waiting on you` on a first visit †.

## Composer

A recessed well: `surface-recessed-*`, `radius-lg`. Focus draws the ring on the well, not the field. Above the well, top to bottom: pre-flight, the offline strip, queued messages. The dock has the thread's sides and `space-4` below, and never takes more than 85% of the chat.

| Piece | Look and words |
| --- | --- |
| Field | `body` on 1.5, padding `space-1` over `space-4`, `space-2` above, at least 2.25 tall |
| Growth | Up to 10rem or 30% of the chat, whichever is less. Then it scrolls and Expand appears. Expanded, the whole well is half the chat |
| Placeholder | `Ask, or describe a change`. During a run: `Add a follow-up` |
| Bar, left to right | Add files, Expand or Shrink, `Context`, `{n} waiting`, the hint, then Stop and Send. `space-1` apart, with `space-2` between Stop and Send |
| Send | Ghost and off when empty, primary when there is something to send. `Queue` during a run or offline |
| Stop | Secondary, left of Send. `Stopping` until the host confirms. While a run goes and the field is empty, Stop stands alone |
| Dropping a file † | The well takes the focus ring and the hint says `Drop to attach` |

Names for icon buttons: `Add files`, `Expand message`, `Shrink message`.

**The hint** is one line, `caption`, `color-muted`. The first that applies shows:

1. `Drop to attach` †
2. `A file didn't upload.` or `{n} files didn't upload.`
3. `Send is on once it uploads.`
4. `Your draft is still here.`, after a conflict
5. `Sends when this finishes.` or, offline, `Sends when you're back.`
6. `⌘ Return sends` or `Ctrl Enter sends`, expanded and not in Touch

**Chips** are at least 1.625 tall: edge, `badge-radius`, `surface-flush-bg`, `caption`, padding 0 over `space-2`. The name is `medium`. The place is mono in `color-muted`. A thin line comes before the revision. Remove is a 1.5 square named `Remove {name}`.

| Chip | Contents |
| --- | --- |
| Selection | Name, place, `{noun} {rev}`. No Remove while a choice of target is open |
| Mention | Name, place |
| File going up | Name, `{n}%`, and a 2px `status-running` line along the bottom |
| File failed | Border 60% `color-danger`, `Didn't upload` in `color-danger`, underlined `Try again` |
| Paste | `Pasted text`, underlined because it opens, then `64 lines` or a word count |

They sit in this order: selection, mentions, files, pastes. They are `space-2` inside the top of the well, `space-1` apart.

**Choice of target:** inside the well, `radius-md`, 10% `color-attention`, padding `space-3`, `small`. `You started this about {first}. You've since picked {second} on {place}.` Then two secondary buttons, right-aligned: `Keep {first} ({place})`, `Switch to {second} ({place})`. The bar shows no hint while the choice is open.

**Offline strip:** `radius-md`, 10% `color-attention`, padding `space-2` over `space-3`, `small`. `You're offline.` in bold, then `Messages wait here and send in order when you're back.`

**Queued message:** a dashed `surface-recessed-border` row, `radius-md`, padding `space-1`, `space-3` at the start. `Next`, or `Then` from the second on, one line of text, `+{n}` for what it carries, ghost `sm` `Remove` †, ghost `sm` `Edit`. With no words of its own it reads `Pasted text, 64 lines`, or the file's name †, and drops the `+{n}`. The list is at most 7.5rem tall, or 11rem in Touch.

**`@` and `/` menu:** `space-2` above the well, at most 26rem wide. Edge, `popup-radius`, floating surface and shadow, padding `space-1`. Rows are at least 2 tall: name in `medium`, place at the right in `caption`, `color-muted`. The current row is `surface-ghost-bg-hover`. Names: `Things to mention`, `Commands`.

**Pre-flight:** `space-3` above what follows it. Edge, `radius-lg`, `material-surface-bg`, padding `space-4`. The goal in `body`, `strong`, tracking -0.012em, the limits in `color-muted`, then the choices, `space-3` apart, side by side when the thread area is at least 41rem wide. Last row: `Or say it your own way below.` and a primary `Start`. When the chat is short, the card scrolls and the composer stays.

## Detail view

| Piece | Look and words |
| --- | --- |
| Pane | `color-bg`, edge on the thread's side, `small` on 1.5 |
| Header | At least 2.75 tall, hairline below. Wide: title in `body`, `strong`, and a ghost close icon named `Close {title}`. With Back: ghost `Back to {where}`, then the title in `small`, `color-muted` |
| Body | Padding `space-4` top, `space-5` sides (`space-4` in Narrow), `space-8` bottom |
| Lead sentence | `body` on 1.5, `space-4` below |
| Section heading | `strong`, `space-5` above, `space-2` below |
| Actions | Right-aligned, `space-4` above |
| Returned focus | A 4px ring at 30% `color-ring` around the card or button. It holds, then fades, in 1200ms |

Back names where it goes: `Back to review`, `Back to message`, `Back to chat`, `Back to waiting on you`.

Titles: `Compare`, `Pasted text`, `Waiting on you`, `Two proposals`, `Context`, and for a check its own name.

**Check.** The verdict with its mark in `body`: `Passed on {noun} {rev}.`, and `You're looking at {current}.` when stale. Then `Run by` and `Finished`, with `Not yet` while it runs. Then `What it did`: the log beside an edge, with a failing line in bold `color-danger`.

**Compare.** The lead says what the move means, in the host's words, or `Nothing has moved since the checks ran.` A table: part, `Checked {base}`, `Now {current}`, `Change`. With no checks at all, `Made from {base}` †. What moved is bold `color-warning`. A part that did not move shows `–`, read as `No change`. Then `What {noun} {current} changed in {file}` over the host's file changes, and a primary `Recheck on {current}`.

- During a conflict the lead is `{Part} was changed on both sides. Yours says {value}. It now says {value}.` The file changes are left out.

- With a list of affected parts: a choice named `Show`, of `Affected ({n})` and `Everything ({n})`, then each part in bold with its reason. Beside the button: `Recheck runs every check, not only the affected ones.`
- Without one: `{app} can't tell what {current} affects, so this shows everything.`

**The proposed change** is a recessed well: edge, `radius-md`, `caption` mono on 1.75. A sign column 1.75 wide. Added lines are 13% `color-success` with a 2px bar at the start, removed ones 9% `color-danger` with the same, unchanged ones `color-muted`. Screen readers hear `added:` or `removed:`. Buttons: `Show all {n} lines`, `Show first 12 lines`.

**Pasted text.** `64 lines. Goes with your message as it is.`, or `Sent as it is.` The text is `caption` mono on 1.6 in a recessed box. Before sending: ghost `Remove`, secondary `Put in message`, held at the bottom of the view. The sheet is `surface-raised-bg` with an edge along its top, rounded top corners, `radius-lg`, and a floating shadow.

## Pending inbox

Title: `Waiting on you`. Lead: `1 thing needs you.`, `{n} things need you.` or `Nothing needs you.`

- **Row:** a full-width button, at least 2.75 tall, padding `space-3` over 0, hairlines between. Arrow, title in `strong`, and under it in `caption`, `color-muted`, the subject and what it holds up. A 4.5rem ruler without labels at the right for a review.
- **Settled:** the title turns regular and `color-muted`, and the second line ends `Applied`, `Rejected`, `Answered` or `Replaced` †.
- **Open, a review:** `Checked on {noun} {base}, the one you're on.` or `Checked on {noun} {base}. You're on {current}.` While a check is still running there, `Checking` replaces `Checked on` †. With no checks, `Made from` does †. With an unknown base, `Made from an unknown {noun}. You're on {current}.` † Then the checks, the reason and the review card's buttons.
- **Its reasons:** `Every check covers this version.`, or `No checks are set up for this.` when there are none †, `Settled here and in the chat.`, or `Apply is off:` with one of `it was checked on an older version`, `the current version isn't known`, `it isn't known what this was made from` †, `this was made from an older version` when there are no checks †, `a check fails`, `checks are still running`, `a check is missing`.
- **Open, a question:** a segmented choice named `Your answer` with nothing picked, then `Answer`, off until one is. Answered: `You answered: {answer}` and ghost `sm` `Change`.
- **News:** under `Since you last looked`. Title, then in `caption`, `color-muted`, the latest line and `{n} updates` when there is more than one.

## Two proposals

**In the thread:** two rows between edges, `small`, padding `space-3` over 0. The letter in mono, the title in bold, one line about it. Then `Compare A and B`, primary until one is chosen. The chosen one adds `You opened this one for review.`

**Lead:** `Both start from {noun} {base}.` After a move, `You're now on {current}, so neither is checked there.` comes next. Then `They differ in {n} places and agree on {n}.`, with `1 place` for one, and no `and agree on` at zero.

- **Side by side**, from 26rem: part, A, `Now {current}`, B. After a move the middle one is `Base {base}`. The middle column is 4% `color-fg` behind `color-muted`. What a proposal changes is bold. Otherwise `No change`, or `Not there` when the base lacks the part.
- **Tabs**, narrower: `A: {title}` and `B: {title}`. Each part shows `Now`, or `Base` after a move, and the proposal in two equal columns.
- **Under each:** a mark and words per check, such as `Build passed on {rev}`, or `Build: stale, passed on {rev}` after a move. Then your limits, with `Your limit, kept` or `Your limit, broken` and why. Then open questions, marked `Still open`. Then a secondary `Review A` or `Review B`, lined up at the bottom.
- **Note:** `{n} other parts stay the same either way.`, or `1 other part stays the same either way.` Then `Opening one for review doesn't apply it.`
- **Can't compare** †: `These can't be compared. A starts from {rev} and B from {rev}.` If one is unknown: `These can't be compared. {A} doesn't say where it started.` `Review A` and `Review B` still work.

## Context

Title: `Context`. Small kbui `Tabs`: `Next`, `Sent`, `Memory`.

**Next**

- Lead: `Your next message goes out with {n} words of this conversation and {n} rules.`
- A bar 8px tall, one part per exchange, as wide as its share of the words, 2px apart, `color-muted`. A part that is left out shrinks to nothing.
- `Conversation`: each exchange has its question in `medium` over up to two lines of answer in `color-muted`, and a ghost `sm` `Leave out`. Left out: struck through, answer folded, `Undo`.
- `Always goes in`: anything the host pins, then the target, then files.
- After a hairline: `The model's provider may also keep its own history. {app} can't see that, so it isn't counted here. A new chat starts without it.` Then a secondary `Start new chat with this`.

**Sent**

- Lead: `What actually went out, kept as it was. Changing the next request never changes these.` or `Nothing has been sent in this chat yet.`
- One row per request, newest first and open, in the inbox's row style: the message in `strong`, and under it in `caption`, `color-muted`, `Sent {time}`. Open, it lists `Conversation`, `About`, `Files`, `Rules`, and the raw request with `Copy`. Empty ones say `Nothing picked` or `None`.

**Memory**

- Lead: `1 rule goes with your next message.` or `{n} rules go with your next message.` Then a secondary `Add a rule`.
- Groups: `This task`, `This repo`, `Everywhere you work`. An empty one says `No rules yet.`
- **Rule:** edge, `radius-md`, `material-surface-bg`, padding `space-3`. The rule in `medium`. In `caption`, `color-muted`: `Source`, `Added {when} by {who}`, `Expires` or `Expired`, `Last sent` or `Not yet`.
- **Its buttons,** ghost `sm`, right-aligned: `Remove`, `Edit`, `Use more widely`, `Mute` or `Unmute`. An expired rule has secondary `Renew` in place of the last two.
- **Muted:** dashed border, no fill, struck through. **Expired:** dashed, no fill, `color-muted`. **Removed:** `Rule removed` and `Undo`.
- **New rule:** a two-line field, then `For this task only. You can use it more widely later.` `Cancel`, `Save rule`.
- **Edit:** the same field in the rule's place, with the rule in it. `Cancel`, `Save`.
- `Return` saves either one, `Shift Return` adds a line, `Escape` cancels. Save is off while the field is empty.
- **Reaching further:** a task rule first gets a choice named `Use this rule in`, of `This repo` and `Everywhere you work`. A repo rule goes straight to everywhere, and an everywhere rule has no `Use more widely`. Then a line and two buttons, `Cancel` first. For a repo, the host's line about who gets it, then `Save for this repo`. For everywhere, `Only you get this rule, in every project you open.` and `Save everywhere`.

**Under an answer:** `Included 1 rule` or `Included {n} rules`, in activity's button style. Open, each rule with its reach, and `Changed since`, `Removed since` or `Muted since`.

## What screen readers hear

**Names.** Visible words name their own control. These have no visible words, or need more:

| Piece | Name |
| --- | --- |
| Chat, and its scrolling thread | `KB Chat`, `Conversation` |
| Your message, an answer | `You`, `KB` |
| Your message, once opened and scrolling | `Your message` |
| The row under an answer, and its arrows | `This answer`, `Earlier version`, `Later version` |
| Message field | `Message` |
| Queued messages. Each button, when there are several | `Waiting to send`. `Edit: {words}`, `Remove: {words}` † |
| Choice of target | `What is this message about?` |
| A paste chip, a failed file | `Pasted text, 64 lines`, `Try {name} again` |
| The proposed change, file changes, the raw request | `Proposed change`, `Changes in {current}`, `Request as sent` |
| Inbox list | `Needs you` |
| A proposal | `A, {title}` |
| Rule fields | `New rule`, `Rule` |
| Buttons on a rule or an exchange | The word, then its subject: `Remove: {rule}`, `Leave out: {title}`, `Undo leaving out: {title}`, `Undo removing: {rule}` |

**Updates.** One polite live region per chat, and nothing in it takes focus. It speaks changes that happen away from focus. An answer's words are not read as they stream; its end is announced.

A result is always announced with the revision it ran on, and `You can apply this now.` is said only when Apply is on.

| When | Words |
| --- | --- |
| An answer ends | `Reply finished.` or `Ready for review: {title}.` |
| Another version ends | `New answer ready. {n} of {n}.` |
| Stop pressed, then confirmed | `Stopping.`, then `Stopped.` It adds `Nothing was changed.` only when the host confirms that |
| Cut short | The words of the line under the answer † |
| Queued | `Queued. It sends when this finishes.` or `Queued. It sends when you're back.` |
| A message didn't send | `Your message didn't send. It's still here.` |
| A sent or queued message returns to the field | `Back in the message field.` |
| Offline, then online | `You're offline. Messages wait here until you're back.`, then `Back online.` |
| Pre-flight opens | `Two quick choices before this starts.`, or `One quick choice before this starts.` † |
| A long paste | `Pasted text added, 64 lines.` |
| A file fails | `{name} didn't upload.` |
| A selection attaches | `{target} added to your message.` |
| A second selection asks | `Your message is about {first}. You just picked {second}. Choose which one it should be about.` |
| That is answered, or the chip is removed | `Your message is about {target}.`, `Removed from your message.` |
| The revision moves on under an open review | `Now on {noun} {current}. The review's checks cover {base}.` With no checks, `The review was made from {base}.` † |
| Recheck starts | `Checking {noun} {current}.` |
| Recheck ends, and Apply is on | `Every check passed on {noun} {rev}. You can apply this now.` |
| Recheck ends, but the revision moved on meanwhile † | `Every check passed on {noun} {rev}. You're now on {current}.` or `A check failed on {noun} {rev}. You're now on {current}.` |
| Recheck ends with a failure | `A check failed on {noun} {rev}.` |
| A check fails by itself | `{Check} failed on {noun} {rev}.` |
| Decision received | `Decision received.` |
| Overdue | `{app} hasn't said whether it was applied.` |
| `Check status` pressed | `Asking {app}.` |
| Applied | `Applied as {noun} {applied}.` After an overdue one, `It was applied, as {noun} {applied}.` |
| Rejected | `Rejected. Nothing changed.` |
| Conflict | `Not applied. {Noun} {current} got there first.` |
| Failed † | `Not applied. {app} couldn't save it.` |
| Superseded † | `A newer proposal replaced this one.` |
| The inbox gains one | `One more is waiting on you: {title}` |
| Settled in the inbox | `Answered: {answer}.`, `Applied: {title}.`, `Rejected: {title}.` |
| A proposal is opened | `Ready for review: {title}. Nothing has been applied.` |
| New chat, and back | `New chat from this answer.` or `New chat started with the context you chose.`, then `Back in the first chat.` |
| Earlier messages | `Earlier messages loaded.` or `Couldn't load earlier messages.` † |
| Left out of context, and undone | `Left out of the next request. The conversation is unchanged.`, `Back in the next request.` |
| A rule is saved, changed or removed, and undone | `Rule saved for this task only.`, `Rule changed.`, `Rule removed.`, `Rule is back.` |
| A rule reaches further | `Now used for everyone in this repo.` or `Now used everywhere you work.` |
| A rule is renewed | `Rule is on again for {length}.`, with the length the host sets |
| A rule is muted, and unmuted | `Rule muted. It won't go in the next request.`, `Rule is on again.` |

## Touch

Everything above, with these changes.

- Buttons, tabs, rows, choices and the message field are at least 2.75rem tall, and icon buttons as wide.
- A chip keeps its size. Its buttons take presses in a 2.75rem square around them.
- The message field's text is at least 1rem, or iOS zooms the page.
- Review buttons share the row's width, 0.375 apart.
- The dock leaves `space-3` or the safe area below, whichever is more.
- The thread ends 3.25rem below its last answer, to clear that answer's buttons.

## Forced colors

- Bar and context bar: `CanvasText`. Gap: `Mark` hatched on `Canvas`. Index: `Highlight`.
- The current menu row has a 2px `Highlight` outline.
- The shimmer is off and its words are `CanvasText`.

## Changing this page

This page is where building starts, not a limit on it. When a better idea turns up while building a part:

- **It changes only how the part looks or reads:** make the change, and update this page in the same pull request with one line on why.
- **It changes behavior, data, a public prop or another part:** build what is written here, and propose the change separately.
- **A † state turns out wrong in a browser:** fix it, update its line and drop the mark. Drop the mark too once a † state works as written.

Rules about safety are never an enhancement to trade away: when Apply is on, what counts as applied, and what a person is told about checks.
