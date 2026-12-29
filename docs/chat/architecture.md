# KB Chat — Architecture & Technical Specification

KB Chat is an agentic chat workspace built on `kbui`. It ships on its own release train—separate from `@kb.ui/react`—so you can adopt one surface at a time in React or non-React apps without migrating your state store.

[Design](design.md) covers what people see and do: layouts, the coverage ruler, long text, reading and motion.

## 1. Why KB Chat exists (research & evidence)

Modern chat UIs already stream text and run tools well. Research in HCI and software engineering shows the real bottleneck is now **human verification, context hygiene, and interruption recovery**:

| Pillar | What goes wrong in ordinary chat | Evidence behind KB Chat's design |
| :--- | :--- | :--- |
| **1. Verification-first review** | Prose claims look identical to verified facts, and long diffs invite rubber-stamping. | Buçinca et al. (CSCW 2021) show passive AI explanations often increase blind trust, whereas targeted forcing functions reduce overreliance; Bacchelli & Bird (ICSE 2013) and SmartBear/Cisco show defect detection peaks at 200–400 LOC. |
| **2. Return & re-entry UX** | Background runs drop you at the bottom of a long log with no clear next action. | Parnin & Rugaber (2011, >10,000 sessions) found only 10% of interrupted sessions resume in under a minute; Mark et al. (CHI 2008) link fragmented attention to higher stress and fatigue. |
| **3. Direct host manipulation** | Pointing at a map tile, file range, or record forces awkward prose descriptions. | DirectGPT (CHI 2024) shows direct visual selection cuts prompt length and editing time; Luminate (CHI 2024) and Sensecape (UIST 2023) show structured comparison beats linear scrollback for options. |
| **4. Conditional pre-flight** | Launching a long run on an ambiguous prompt locks in wrong assumptions, while asking questions on clear prompts wastes time. | Barke et al. (*Grounded Copilot*, OOPSLA 2023) show users switch between *acceleration* (zero friction) and *exploration* (alignment); Laban et al. (2025) measure ~39% lower performance when models lock onto early multi-turn assumptions. |
| **5. Editable working context** | Failed debugging tangents stay in the prompt and quietly degrade later turns. | Liu et al. (*Lost in the Middle*, TACL) show middle-context drop-off; Chroma Research (*Context Rot*, 2025) shows plausible distractors degrade accuracy across 18 frontier models well below token limits. |
| **6. Scoped provenance memory** | Global black-box memory bleeds across workspaces and hides why a rule fired. | Stateful-memory and Contextual Integrity studies document three recurring failures: cross-context pollution, stale "ghost" rules, and loss of user agency. |

---

## 2. Product scope & ownership rules

KB Chat pairs a complete everyday chat experience with the six pillars above.

### Everyday chat baseline
- **Non-scroll-jacking thread:** Follows the bottom only when you are already at the bottom, and stops at the first line of an answer taller than the view. Anchors to a stable item and offset during earlier-page loads, streaming, or card resize, and shows `Jump to new replies` when you scroll up.
- **Multiline composer:** Supports code paste, drag-and-drop files (with a keyboard equivalent), host-supplied `@`-mentions and `/`-commands, pending upload/retry/remove states, IME-safe Enter handling, and draft preservation when a send fails.
- **Activity, controls & layout:** Groups tool activity (`ActivityGroup`), exposes stop/queue/retry/branch actions, works keyboard-first, adapts to narrow sidebars and wide panes, and meets full accessibility standards.

### Six native pillars
1. **Verification-first review & live freshness:** Durable `Review` records (`Subject`, `Proposal`, `Evidence`, `Decision`, `ExecutionReceipt`) track named checks, covered revisions, and timestamps. `Outcome` (`passed | failed | running | unknown`) stays separate from `Freshness` (`fresh | stale | unknown`). Two `null` revisions never match, and assistant prose can never certify itself.
2. **Return & re-entry UX:** A deterministic `ReturnHeader` appears only when something material changed while you were away (zero LLM calls). It keeps `viewed`, `explicitlyReviewed`, and `authorized` separate, advances the seen cursor only after visible render, puts blocking questions first, and batches informational updates by `reviewId`.
3. **Direct host manipulation:** Live host selections attach as removable chips. Sending freezes the target identity; changing the host selection mid-draft asks whether to `Keep` the first target or `Switch to` the new one. Jumping into the host editor, map, or diff restores your keyboard focus on return.
4. **Conditional pre-flight alignment:** Clear requests run without ceremony. Only when ambiguity changes target, cost, or reversibility does KB Chat show one compact `PreFlightCard` (goal, scope boundary, 1–2 binary choices, and a free-text escape). Answering intent never authorizes an irreversible mutation.
5. **Editable working context (`ContextShelf`):** `ContextPlan` previews your next outgoing request—attachments, pinned constraints, excluded tangents with undo, and an honest label when a provider keeps opaque history. The readable transcript stays intact, and actual sent payloads are stored separately from previews.
6. **Scoped memory with provenance (`MemoryDrawer`):** New rules default to `task` scope and require an explicit save to widen to `repo` or `personal`. Each rule records source, owner, scope, creation time, expiry, and last confirmed inclusion. The inline `"Included N rules"` chip reports delivery only—it never claims model influence.

### Ownership & capability rules
- **Single-writer ownership:** Every state value (transcript items, draft text, pending reviews, active selection) has one writer. Mixing controlled and managed ownership on the same transcript is rejected at the API boundary. You can still mix ownership across *different* values (for example, a host-controlled `Thread` with a locally managed `Composer` draft).
- **Controlled-first, zero mandatory adapters:** Pass your native data via props, callbacks, and render slots. The event reducer in `@kb.ui/chat-core` is optional, so you never mirror your store into a second authoritative store.
- **Callback-driven capabilities:** Leave out `onStop`, `onQueue`, `onCompare`, `onRecheck`, `onInspect`, `onApprove`, or `onReject` and KB Chat hides that control. Temporarily blocked actions take `{ disabled, reason }` per action so stale proposals can still be Compared or Rejected. There is no global boolean capability bag.

---

## 3. Three-layer framework-agnostic architecture

See [ADR-0001](../adr/0001-kb-chat-three-layer-architecture.md) for the full decision, tradeoffs, and revisit triggers.

```mermaid
flowchart TB
    subgraph KBUI["kbui Monorepo (Independent Release Trains)"]
        direction LR
        BASE["Base Train (0.17.x)<br/>@kb.ui/tokens • @kb.ui/css • @kb.ui/react"]
        CHAT["Chat Train (0.1.x, independent)<br/>@kb.ui/chat-core • @kb.ui/chat"]
    end

    subgraph Core["Layer 1: @kb.ui/chat-core (Pure TS, 0 runtime deps)"]
        FN["Pure Functions<br/>assessEvidence • compareReviews<br/>summarizeReturn • buildContextPlan"]
        CTRL["Framework-Free Controllers & Optional Reducer<br/>subscribe/getSnapshot • Idempotent Events"]
    end

    subgraph Styles["Layer 2: @kb.ui/chat-core/styles.css"]
        CSS["Plain CSS on @kb.ui/tokens<br/>Semantic data-* state contract"]
    end

    subgraph ReactPkg["Layer 3: @kb.ui/chat (React + @kb.ui/react peer)"]
        SHELL["Chat • Root • Thread • Composer • ActivityGroup"]
        REV["ReviewCard • EvidenceStrip • ReturnHeader • PendingInbox"]
        GUIDE["PreFlightCard • ContextShelf • MemoryDrawer"]
    end

    subgraph Hosts["Host Consumers"]
        REACT["React Host Apps"]
        NONREACT["Future Non-React Adapters<br/>(Svelte, Vue, Solid, Custom Elements)"]
        CAN["Headless TS Document-Reviewer Canary (CI)"]
    end

    BASE -. "CSS custom properties" .-> Styles
    BASE -. "peerDependency" .-> ReactPkg
    Core --> ReactPkg
    Styles --> ReactPkg
    Core --> NONREACT
    Styles --> NONREACT
    Core --> CAN
    ReactPkg --> REACT
```

| Layer & Package | Path | Runtime Deps | Owns | Must Never Import |
| :--- | :--- | :--- | :--- | :--- |
| **1. Headless Core** (`@kb.ui/chat-core`) | `packages/chat-core` | None (`0`) | Serializable types, pure functions, `subscribe`/`getSnapshot` controllers (drafts, receipts, selection freeze), optional event reducer | React, DOM, storage, network, provider SDKs, host product code |
| **2. Styles & DOM Contract** (`@kb.ui/chat-core/styles.css`, re-exported at `@kb.ui/chat/styles.css`) | `packages/chat-core/styles.css` | `@kb.ui/tokens` CSS variables only | Plain CSS driven by semantic classes and `data-*` state attributes | React, JS-in-CSS, global resets, internal `@kb.ui/react` classes |
| **3. Thin React Adapter** (`@kb.ui/chat`) | `packages/chat` | `@kb.ui/chat-core` (`react`, `@kb.ui/react` peers) | Controlled React components, render slots, ARIA wiring, DOM lifecycle hooks (`ResizeObserver`, portals, focus restoration) | Domain freshness/concurrency math, transport/SDK clients, host-specific switches |

---

## 4. Core domain model (`@kb.ui/chat-core`)

### Independent `Outcome` and `Freshness`

A failed check on the current revision is **fresh and failed**—never collapse outcome and freshness into one status. Missing (`null`) revisions never compare equal.

```ts
export type Revision = string | number;
export type Outcome = "passed" | "failed" | "running" | "unknown";
export type Freshness = "fresh" | "stale" | "unknown";

export interface NavTarget {
  readonly kind: string;
  readonly ref: string;
  readonly label: string;
}

export interface Check<R extends Revision = Revision> {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly scope?: string | undefined;
  readonly outcome: Outcome;
  readonly coveredRevision: R | null;
  readonly checkedAt: string;
  readonly target?: NavTarget | undefined;
}

export interface AssessedCheck<R extends Revision = Revision> {
  readonly check: Check<R>;
  readonly freshness: Freshness;
  readonly currentRevision: R | null;
  readonly reason: string;
}
```

### Pure core functions (Entry Point #4)

- **`assessEvidence<R>(checks, currentRevision)`:** Marks a check `fresh` only when both revisions are non-null and equal, `stale` when non-null and different, and `unknown` if either is `null`. Assistant prose has no `Check` record and can never certify `fresh` or `passed`.
- **`compareReviews<R>(baseRevision, currentRevision, checks?)`:** Keeps target drift (`baseRevision` vs `currentRevision`) separate from check freshness, and works with zero checks for drift-only wrappers.
- **`summarizeReturn<R>(lastSeen, current)`:** Deterministic with zero LLM calls. Returns `null` when nothing material changed. When `lastSeen` is `null`, it shows pending decisions only and makes no claim about what changed while you were away.
- **`buildContextPlan(input)`:** Builds a serializable preview of attachments, pinned constraints, excluded tangents (with undo), included memory rules, and any opaque provider-history note.

### Execution receipts, concurrency & optional reducer

```ts
export interface DecisionCommand<R extends Revision = Revision> {
  readonly commandId: string;
  readonly reviewId: string;
  readonly proposalVersion: R;
  readonly expectedRevision: R;
  readonly action: "approve" | "reject" | "apply" | "recheck" | string;
}

export type ReceiptStatus =
  | "unconfirmed"
  | "received"
  | "applied"
  | "conflict"
  | "rejected"
  | "failed"
  | "superseded";
```

**Hard delivery invariants:**
- **Approval ≠ Applied:** Show `Decision received` only after host acknowledgment and `Applied` only after a host execution receipt. A `void` controlled callback never synthesizes `applied`. Timeouts prompt `Check status` before retry.
- **Disconnect ≠ Cancel:** Losing transport updates connection state only. Cancellation stays `pending` until host-acknowledged (a late completion can still win).
- **Optimistic concurrency:** Commands carry `{ commandId, reviewId, proposalVersion, expectedRevision }` and reuse `commandId` on retry of the same intent. Pending decisions reconcile by stable `reviewId` across reloads.
- **Optional event reducer:** Events carry `{ schemaVersion, scope, streamId, sequence, eventId, type }`. Deduplicate by `(scope, streamId, eventId)`, buffer short gaps, refresh from snapshot on persistent gaps or unknown decision events, pause affected actions during reconciliation, and never let historical pagination advance the live cursor.

---

## 5. Shared styles & `data-*` DOM contract

`@kb.ui/chat-core/styles.css` (re-exported at `@kb.ui/chat/styles.css`) is plain CSS built strictly on `@kb.ui/tokens` custom properties, plus its own `--kb-chat-*` properties derived from them or set in the [design](design.md#style-contract):
- Zero global resets, zero JS-in-CSS, and zero `@kb.ui/react` internal class selectors.
- State rules bind to semantic `data-*` attributes so any framework adapter gets the same visuals without copying CSS:
  - `[data-drift="current" | "drifted" | "unknown"]`
  - `[data-freshness="fresh" | "stale" | "unknown"]`
  - `[data-outcome="passed" | "failed" | "running" | "unknown"]`
  - `[data-receipt="unconfirmed" | "received" | "applied" | "conflict" | "rejected" | "failed" | "superseded"]`
  - `[data-layout="wide" | "narrow"]`, `[data-scope="task" | "repo" | "personal"]`
  - Touch, detail-view, folding and expansion attributes are listed in the [style contract](design.md#style-contract)
- Full parity across light, `kb.dark`, `kb.forced` (`forced-colors: active`), and `prefers-reduced-motion`.
- Never imported by `@kb.ui/css` or `@kb.ui/react`; existing `@kb.ui/react`-only consumers receive zero chat CSS or JS.

---

## 6. React surface (`@kb.ui/chat`) & entry points

| Entry Point | Target Phase | How you use it |
| :--- | :---: | :--- |
| **#2 Controlled Workspace** | Phase 1 | `<Chat items={...} getKey={...} renderItem={...} onSend={...} onStop={...} />` |
| **#3 Composable Parts** | Phase 1 | `<Chat.Thread>`, `<Chat.Composer>`, `<Chat.ActivityGroup>`, `<Chat.ReviewCard>`, `<Chat.EvidenceStrip>`, `<Chat.ReturnHeader>` (work standalone without `<Chat.Root>`) |
| **#4 Pure Core Functions** | Phase 1 | `import { assessEvidence, compareReviews, summarizeReturn } from "@kb.ui/chat-core"` |
| **#1 Managed Endpoint** | Phase 4 | `<Chat endpoint="/api/chat" />` against a versioned reference endpoint |

### Accessibility & responsive layout
- Wide panes show detail beside the thread; narrow sidebars open a stacked detail view with a named `Back` action that keeps your draft intact and restores keyboard focus.
- Background status updates never steal focus.
- Live regions announce each completed step once, and every status is labeled in words (never color alone).
- Every surface is checked under keyboard-only navigation, 200% zoom, long strings, `prefers-reduced-motion`, light/dark themes, and `forced-colors: active`.

---

## 7. Host integration patterns & portability canary

### Host-agnostic adoption patterns
1. **Swap one surface at a time:** Adopt `ReviewCard`, then `Thread`, then `Composer` and `ReturnHeader`. Because your host remains the single writer, rolling back any surface is a one-component swap with zero data migration.
2. **Multi-revision runtime hosts:** Track save drift with `baseRevision` vs `currentRevision`. Model secondary runtime freshness (like an emulator-loaded or preview-deployed revision) as an independent `Check<number>`—never conflate it with `currentRevision`.
3. **Multi-view hosts:** Share a stable `reviewId` across detail and queue views so acting in one immediately updates the other. Never infer test coverage from filenames; if a runner cannot map a check to a file subset, mark it historical for the new head.

### Headless document-reviewer canary (CI gate)
`packages/chat-core` includes a plain TypeScript document-reviewer canary with zero React or host imports. It runs a proposed paragraph edit, a concurrent source edit, drift plus citation-check staleness, return summarization, and stale-apply conflict rejection. Any core change that introduces React or host coupling fails CI immediately.

---

## 8. Independent versioning & release isolation

See [ADR-0002](../adr/0002-kb-chat-independent-release-trains.md) for the release isolation decision.

- `release-please` stays the single release tool (no Changesets).
- Root `"."` in `release-please-config.json` excludes `["packages/chat-core", "packages/chat"]` so chat commits never bump `@kb.ui/tokens`, `@kb.ui/css`, or `@kb.ui/react`.
- `packages/chat-core` (`chat-core-v*`) and `packages/chat` (`chat-v*`) release on independent component-tagged trains.
- Wire `schemaVersion` versions independently from npm semver; additive wire fields never break older hosts.
- `scripts/pack.check.ts` and `scripts/check-consumer.ts` verify:
  1. `@kb.ui/chat-core` installs and runs without React.
  2. `@kb.ui/react`-only consumers receive zero chat JS or CSS.
  3. `@kb.ui/chat` builds and runs against both the lowest supported (`0.15.x`) and current (`0.17.x`) `@kb.ui/react` peer versions.

---

## 9. Four-phase roadmap & hard release blockers

| Phase | Train | What ships | Primary gate |
| :--- | :---: | :--- | :--- |
| **Phase 1** | `chat-v0.1.0` | Workspace & `release-please` isolation, `@kb.ui/chat-core` domain + controllers + optional reducer + canary, `styles.css` `data-*` contract, `@kb.ui/chat` controlled shell/review/return + Storybook, incremental host wiring | Replay/concurrency/failure suite, headless canary CI, tarball & consumer checks (`0.15.x` + `0.17.x`) |
| **Phase 2** | `chat-v0.2.0` | Removable selection chips (freeze on send, mid-draft prompt), focus-restoring host jumps, `PreFlightCard`, `PendingInbox` | Keyboard-only walkthrough, single live-region announcement, 200% zoom, `prefers-reduced-motion`, narrow sidebar |
| **Phase 3** | `chat-v0.3.0` | `buildContextPlan` + `ContextShelf` (preview vs sent, tangent undo, opaque-history label), `MemoryDrawer` + `"Included N rules"` chip | Cross-workspace/identity isolation, logout cache clear, delayed-response race, sent-payload accuracy |
| **Phase 4** | `chat-v0.4.0` | Opt-in selective partial re-review (with full-compare fallback), side-by-side `CompareLanes`, deferred Entry Point #1 (`<Chat endpoint="..." />`), 1-hour read-only guide, isolated protocol connector seam | Full-compare fallback on incomplete graphs, zero leakage into default bundles |

### Hard release blockers
1. Any stale mutation allowed without fresh review or host recheck.
2. Any cross-workspace or post-logout state leak.
3. Any lost user draft on failed send, conflict, or narrow-pane navigation.
4. Any chat JS or CSS leaking into `@kb.ui/react`-only consumers.
5. Any commit under `packages/chat*` triggering a base `kbui` release PR in `release-please`.
