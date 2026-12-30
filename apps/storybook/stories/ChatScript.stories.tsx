import { Chat, type ChatDetail, type ReturnSnapshot } from "@kb.ui/chat";
import "@kb.ui/chat/styles.css";
import { Button } from "@kb.ui/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo, useRef, useState } from "react";

type ScriptTurn = {
  readonly id: string;
  readonly role: "question" | "answer";
  readonly paragraphs: readonly string[];
  readonly busy?: boolean | undefined;
};
export type ChatScriptClock = {
  advance: (ms: number) => void;
  step: () => void;
  reset: () => void;
  now: () => number;
};
declare global {
  interface Window {
    __kbChatClock?: ChatScriptClock | undefined;
  }
}

const MILESTONES = [250, 500, 750, 1000] as const;
const SEED_EXCHANGES: readonly (readonly [string, string, string])[] = [
  [
    "Summarize the retry limits and queue depth for the background worker pool.",
    "The pool keeps up to four concurrent jobs per host and bounds each queued item to three retry attempts with exponential backoff at 250ms, 1000ms, and 4000ms before moving failures to the dead-letter queue.",
    "Workers emit a heartbeat every five seconds so stalled leases expire within fifteen seconds without duplicating completed writes across healthy hosts.",
  ],
  [
    "How are dead-letter items inspected and replayed after an upstream outage?",
    "Dead-letter records retain their original idempotency key, serialized payload digest, and the failure reason from each retry attempt for bounded replay.",
    "Operators replay a slice by time window or error class at normal priority while the storage layer absorbs duplicate keys matching committed revisions.",
  ],
  [
    "What happens to active leases when a host restarts during a rolling deploy?",
    "Shutdown stops claiming new work immediately and waits up to ten seconds for in-flight jobs to commit their final checkpoint before releasing remaining leases.",
    "Metrics split graceful handoffs from expired leases so deploy churn never triggers false-positive stall alerts while healthy workers resume cleanly.",
  ],
  [
    "Which configuration checks cover revision r12 before we adjust the pool?",
    "Schema validation, queue saturation simulation, and lease-expiry recovery all passed on revision r12 with zero dropped messages, under 140 MB peak memory, and p99 latency under 45ms.",
    "Any change to timeout or backoff values invalidates those checks until they run again against the newer revision.",
  ],
];
const INITIAL_TURNS: readonly ScriptTurn[] = SEED_EXCHANGES.flatMap(([question, p1, p2], i) => [
  { id: `turn-${i * 2 + 1}`, role: "question", paragraphs: [question] },
  { id: `turn-${i * 2 + 2}`, role: "answer", paragraphs: [p1, p2] },
]);

const LAST_SEEN: ReturnSnapshot<string> = { revision: "r12", pendingDecisions: [], updates: [] };
const UPDATED_SNAPSHOT: ReturnSnapshot<string> = {
  revision: "r13",
  pendingDecisions: [
    {
      reviewId: "rev-timeout",
      label: "Tighten worker timeout budget",
      blocking: true,
      revision: "r12",
      viewed: false,
      explicitlyReviewed: false,
      authorized: false,
    },
  ],
  updates: [
    {
      id: "upd-r13",
      reviewId: "rev-timeout",
      summary: "Revision r13 updated worker defaults",
      material: true,
      recordedAt: "2026-01-01T00:00:01Z",
    },
  ],
};

const STREAM_PARAGRAPHS: readonly (readonly [number, string])[] = [
  [
    500,
    "Lowering the per-job timeout from 15s to 8s catches stuck connections sooner and frees worker slots earlier during upstream stalls.",
  ],
  [
    750,
    "Longer batch exports need a dedicated queue class so routine retries do not cut off valid work in progress.",
  ],
  [
    1000,
    "Revision r13 landed while this answer finished, so the earlier r12 checks no longer cover the current state.",
  ],
];

function turnsForClock(clockMs: number): readonly ScriptTurn[] {
  const turns: ScriptTurn[] = [...INITIAL_TURNS];
  if (clockMs >= 250)
    turns.push({
      id: "turn-9",
      role: "question",
      paragraphs: ["What changes if we tighten the timeout budget on the worker pool?"],
    });
  if (clockMs >= 500)
    turns.push({
      id: "turn-10",
      role: "answer",
      paragraphs: STREAM_PARAGRAPHS.filter(([at]) => clockMs >= at).map(([, text]) => text),
      busy: clockMs < 1000,
    });
  return turns;
}

const SHELL_STYLES = [
  ".kb-chat-script{display:flex;flex-direction:column;height:100dvh;box-sizing:border-box;background:var(--kb-color-bg);color:var(--kb-color-fg);font-family:var(--kb-font-sans)}",
  ".kb-chat-script-bar{display:flex;align-items:center;gap:var(--kb-space-2);padding:var(--kb-space-2) var(--kb-space-4);border-bottom:1px solid var(--kb-color-border);font-size:var(--kb-text-small-size)}",
  ".kb-chat-script-bar h1{margin:0;margin-inline-end:auto;font-size:var(--kb-text-small-size);font-weight:var(--kb-font-weight-strong)}",
  ".kb-chat-script>.kb-chat{flex:1 1 auto;min-height:0}",
  ".kb-chat-script .kb-chat-return{position:absolute;top:var(--kb-space-3);inset-inline:var(--kb-space-4);z-index:2;display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:var(--kb-space-2);padding:var(--kb-space-2) var(--kb-space-3);border:1px solid var(--kb-color-border);border-radius:var(--kb-radius-md);background:var(--kb-surface-floating-bg,var(--kb-color-bg));box-shadow:var(--kb-surface-floating-shadow);font-size:var(--kb-text-small-size)}",
  ".kb-chat-script .kb-chat-return .kb-chat-ruler{grid-column:1 / -1}",
  ".kb-chat-script .kb-chat-return p,.kb-chat-script article p{margin:0}",
  ".kb-chat-script article p+p{margin-top:var(--kb-space-3)}",
].join("\n");

function ChatScriptFixture() {
  const [clockMs, setClockMs] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const clockRef = useRef(0);
  const clock = useMemo<ChatScriptClock>(() => {
    const set = (next: number) => {
      clockRef.current = next;
      setClockMs(next);
    };
    return {
      advance: (ms) => {
        if (Number.isFinite(ms) && ms > 0) set(clockRef.current + ms);
      },
      step: () => set(MILESTONES.find((mark) => mark > clockRef.current) ?? clockRef.current),
      reset: () => {
        set(0);
        setDetailOpen(false);
        setDismissed(false);
      },
      now: () => clockRef.current,
    };
  }, []);

  useEffect(() => {
    window.__kbChatClock = clock;
    return () => {
      delete window.__kbChatClock;
    };
  }, [clock]);

  const items = useMemo(() => turnsForClock(clockMs), [clockMs]);
  const moved = clockMs >= 1000;
  const detail: ChatDetail | null = detailOpen
    ? {
        title: "Revision r13",
        backTo: "review",
        content: <p>Checks passed on revision r12. Revision r13 updated worker defaults.</p>,
      }
    : null;

  return (
    <main className="kb-chat-script" data-clock-ms={clockMs}>
      <style>{SHELL_STYLES}</style>
      <header className="kb-chat-script-bar">
        <h1>Chat script</h1>
        <output aria-label="Script clock">{`${clockMs}ms`}</output>
        <Button size="sm" variant="secondary" onClick={clock.step}>
          Next step
        </Button>
        <Button size="sm" variant="secondary" onClick={() => clock.advance(250)}>
          Advance 250ms
        </Button>
        <Button size="sm" variant="ghost" onClick={clock.reset}>
          Reset
        </Button>
      </header>
      <h2 className="kb-chat-sr">Conversation</h2>
      <Chat
        items={items}
        getKey={(item) => item.id}
        latestNeedsReview={moved}
        detail={detail}
        onCloseDetail={() => setDetailOpen(false)}
        announcement={moved ? "Now on revision r13. The review checks cover revision r12." : null}
        header={
          <Chat.ReturnHeader
            lastSeen={LAST_SEEN}
            current={moved ? UPDATED_SNAPSHOT : LAST_SEEN}
            visible={moved && !dismissed}
            ruler={{
              revisions: ["r11", "r12", "r13"],
              coveredRevision: "r12",
              currentRevision: moved ? "r13" : "r12",
            }}
            onShowReview={() => setDetailOpen(true)}
            onDismiss={() => setDismissed(true)}
          />
        }
        renderItem={(item) => (
          <article
            data-role={item.role}
            aria-label={item.role === "question" ? "You" : "Assistant"}
            aria-busy={item.busy ? "true" : undefined}
          >
            {item.paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </article>
        )}
      />
    </main>
  );
}

const meta = {
  title: "Site/Chat script",
  component: ChatScriptFixture,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof ChatScriptFixture>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
