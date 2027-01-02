import {
  type ChangeLine,
  Chat,
  type ChatDetail,
  type Check,
  createDraftController,
  type DraftPaste,
  type ReturnSnapshot,
} from "@kb.ui/chat";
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

function useScriptClock(onReset: () => void) {
  const [clockMs, setClockMs] = useState(0);
  const clockRef = useRef(0);
  const resetRef = useRef(onReset);
  resetRef.current = onReset;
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
        resetRef.current();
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

  return { clockMs, clock };
}

function ChatScriptFixture() {
  const [detailOpen, setDetailOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const { clockMs, clock } = useScriptClock(() => {
    setDetailOpen(false);
    setDismissed(false);
  });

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

type HoldTurn =
  | ScriptTurn
  | {
      readonly id: string;
      readonly role: "other";
      readonly phase: "running" | "done";
      readonly summary: string;
      readonly steps: readonly { readonly label: string; readonly outcome: "passed" | "running" }[];
      readonly open?: boolean | undefined;
    };

const pairTurns = (prefix: string, rows: readonly (readonly [string, string, string])[]) =>
  rows.flatMap<ScriptTurn>(([q, p1, p2], i) => [
    { id: `${prefix}-q${i + 1}`, role: "question", paragraphs: [q] },
    { id: `${prefix}-a${i + 1}`, role: "answer", paragraphs: [p1, p2] },
  ]);
const EARLIER_TURNS = pairTurns("earlier", [
  [
    "How were worker leases tracked before revision r11?",
    "Earlier revisions stored lease timestamps in a single table without per-host heartbeat partitioning.",
    "Migrating to per-host heartbeats cut lock contention during rolling restarts.",
  ],
]);
const EXTRA_TURNS = pairTurns("extra", [
  [
    "How do queue priorities interact with dead-letter replays during peak traffic?",
    "Replayed items enter at normal priority with a per-minute cap so live customer writes keep their latency budget.",
    "Operators can raise the cap temporarily once worker saturation drops below seventy percent.",
  ],
  [
    "What telemetry confirms that lease handoffs finished cleanly after a deploy?",
    "Each draining worker emits a handoff summary counter alongside zero expired-lease alerts across the rollout window.",
    "Dashboards compare checkpoint commit timestamps against shutdown start to confirm no job stalled.",
  ],
]);
const ABOVE_STEPS = [
  "Read worker pool config",
  "Inspect backoff schedule",
  "Verify dead-letter replay",
  "Check lease heartbeat interval",
].map((label) => ({ label, outcome: "passed" as const }));

function ScrollHoldFixture({ touch = false }: { readonly touch?: boolean | undefined }) {
  const [earlierLoaded, setEarlierLoaded] = useState(false);
  const [sentTurns, setSentTurns] = useState<readonly HoldTurn[]>([]);
  const { clockMs } = useScriptClock(() => {
    setEarlierLoaded(false);
    setSentTurns([]);
  });

  const items = useMemo<readonly HoldTurn[]>(() => {
    const base: HoldTurn[] = [
      ...(earlierLoaded ? EARLIER_TURNS : []),
      ...(INITIAL_TURNS[0] ? [INITIAL_TURNS[0]] : []),
      {
        id: "seed-act-above",
        role: "other",
        phase: "done",
        summary: "Checked 4 pool files",
        open: clockMs < 750,
        steps: ABOVE_STEPS,
      },
      ...INITIAL_TURNS.slice(1),
      ...EXTRA_TURNS,
      {
        id: "live-q",
        role: "question",
        paragraphs: ["What changes if we tighten the timeout budget on the worker pool?"],
      },
      {
        id: "live-act-below",
        role: "other",
        phase: clockMs < 500 ? "running" : "done",
        summary: "Scanned 4 timeout paths",
        steps: [
          { label: "Read timeout defaults", outcome: "passed" },
          { label: "Check batch export queue", outcome: "passed" },
          { label: "Trace lease expiry", outcome: clockMs < 250 ? "running" : "passed" },
          ...(clockMs >= 250
            ? [
                {
                  label: "Compare revision r13",
                  outcome: (clockMs < 500 ? "running" : "passed") as "passed" | "running",
                },
              ]
            : []),
        ],
      },
    ];
    if (clockMs >= 250) {
      base.push({
        id: "live-a",
        role: "answer",
        paragraphs: STREAM_PARAGRAPHS.slice(0, clockMs >= 750 ? 3 : clockMs >= 500 ? 2 : 1).map(
          ([, text]) => text,
        ),
        busy: clockMs < 750,
      });
    }
    return [...base, ...sentTurns];
  }, [clockMs, earlierLoaded, sentTurns]);

  return (
    <main className="kb-chat-script" data-clock-ms={clockMs}>
      <style>{SHELL_STYLES}</style>
      <Chat
        touch={touch}
        items={items}
        getKey={(item) => item.id}
        getRole={(item) => item.role}
        earlierStatus={earlierLoaded ? "none" : "idle"}
        onLoadEarlier={() => setEarlierLoaded(true)}
        footer={
          <Chat.Composer
            onSend={(payload) => {
              const id = `sent-${sentTurns.length + 1}`;
              setSentTurns((prev) => [
                ...prev,
                { id, role: "question", paragraphs: [payload.text] },
                {
                  id: `${id}-reply`,
                  role: "answer",
                  paragraphs: [`Confirmed follow-up: ${payload.text}`],
                },
              ]);
              return { status: "ok" as const };
            }}
          />
        }
        renderItem={(item) =>
          item.role === "other" ? (
            <Chat.ActivityGroup {...item} />
          ) : (
            <article
              data-role={item.role}
              aria-label={item.role === "question" ? "You" : "Assistant"}
              aria-busy={item.busy ? "true" : undefined}
            >
              {item.paragraphs.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </article>
          )
        }
      />
    </main>
  );
}

export const ScrollHold: StoryObj<typeof ScrollHoldFixture> = {
  render: (args) => <ScrollHoldFixture {...args} />,
};

const LONG_SENT_MESSAGE = [
  "Before we tighten the worker timeout budget from fifteen seconds to eight seconds across the regional pools, please audit every queue class that shares the default lease table and list which jobs regularly cross six seconds under normal load.",
  "Last month we saw three overnight backfill runs stall when a downstream warehouse replica paused replication for twelve seconds, and the retry handler re-enqueued the whole batch instead of resuming from the last committed checkpoint.",
  "I want to keep the eight-second ceiling for interactive requests while carving out an explicit queue class for report exports, bulk index rebuilds, and partner webhook replays so none of those paths trip false-positive stall alerts during peak traffic.",
  "Also check how the graceful shutdown hook drains in-flight leases during a rolling deploy: if a worker stops claiming new jobs ten seconds before exit, confirm whether the lease expiry monitor waits for the final heartbeat or hands the job to a peer host immediately.",
  "Finally, summarize which configuration checks already ran on revision r12, which ones need to run again after we split the queue classes, and whether any dashboard threshold or alert rule assumes a single global timeout across all worker pools.",
].join("\n\n");

const LONG_SENT_TURNS: readonly ScriptTurn[] = [
  ...INITIAL_TURNS.slice(0, 4),
  {
    id: "sent-short",
    role: "question",
    paragraphs: ["Which queue classes share the default lease table today?"],
  },
  {
    id: "answer-short",
    role: "answer",
    paragraphs: [
      "Interactive jobs, scheduled report exports, and webhook replays currently share the default pool.",
    ],
  },
  {
    id: "sent-long",
    role: "question",
    paragraphs: [LONG_SENT_MESSAGE],
  },
  {
    id: "answer-long",
    role: "answer",
    paragraphs: Array.from(
      { length: 8 },
      (_, i) =>
        `Finding ${i + 1}: isolating long-running exports onto a dedicated queue preserves the eight-second interactive timeout while keeping checkpointed batch jobs off the stall alarm during replica pauses.`,
    ),
  },
];

function SentMessageFoldFixture({ touch = false }: { readonly touch?: boolean | undefined }) {
  useScriptClock(() => {});
  return (
    <main className="kb-chat-script">
      <style>{SHELL_STYLES}</style>
      <Chat
        touch={touch}
        items={LONG_SENT_TURNS}
        getKey={(item) => item.id}
        getRole={(item) => item.role}
        renderItem={(item) =>
          item.role === "question" ? (
            <Chat.SentMessage data-testid={item.id} text={item.paragraphs.join("\n\n")} />
          ) : (
            <article data-testid={item.id} data-role="answer" aria-label="Assistant">
              {item.paragraphs.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </article>
          )
        }
      />
    </main>
  );
}

export const SentMessageFold: StoryObj<typeof SentMessageFoldFixture> = {
  render: (args) => <SentMessageFoldFixture {...args} />,
};

export const SentMessageFoldTouch: StoryObj<typeof SentMessageFoldFixture> = {
  args: { touch: true },
  render: (args) => <SentMessageFoldFixture {...args} />,
};

function CoverageRulerFixture({
  variant = "drift",
}: {
  readonly variant?: "drift" | "failed" | "many";
}) {
  useScriptClock(() => {});
  const failed = variant === "failed";
  const revs =
    variant === "many" ? ["r10", "r11", "r12", "r13", "r14", "r15"] : ["r10", "r11", "r12", "r13"];
  const checks: readonly Check<string>[] = [
    {
      id: "b",
      name: "Build",
      source: "ci",
      outcome: "passed",
      coveredRevision: "r12",
      checkedAt: "2026-01-01T00:00:00Z",
    },
    {
      id: "t",
      name: "Tests",
      source: "ci",
      outcome: failed ? "failed" : "passed",
      coveredRevision: failed ? "r13" : "r11",
      checkedAt: "2026-01-01T00:00:00Z",
    },
  ];
  return (
    <main className="kb-chat-script">
      <style>{SHELL_STYLES}</style>
      <Chat
        items={[{ id: "rev-1", role: "other" as const }]}
        getKey={(i) => i.id}
        getRole={(i) => i.role}
        renderItem={() => (
          <Chat.ReviewCard
            title="Tighten worker timeout budget"
            subject="worker.ts"
            baseRevision={failed ? "r13" : "r12"}
            currentRevision={variant === "many" ? "r15" : "r13"}
            revisions={revs}
            checks={checks}
          />
        )}
      />
    </main>
  );
}
export const CoverageRulerDrift: StoryObj<typeof CoverageRulerFixture> = {
  args: { variant: "drift" },
  render: (a) => <CoverageRulerFixture {...a} />,
};
export const CoverageRulerFailed: StoryObj<typeof CoverageRulerFixture> = {
  args: { variant: "failed" },
  render: (a) => <CoverageRulerFixture {...a} />,
};
export const CoverageRulerMany: StoryObj<typeof CoverageRulerFixture> = {
  args: { variant: "many" },
  render: (a) => <CoverageRulerFixture {...a} />,
};

const REVIEW_CHANGE_LINES: readonly ChangeLine[] = Array.from({ length: 26 }, (_, i) =>
  i === 3
    ? {
        sign: "+",
        text: "const workerTimeoutPolicy = resolvePoolTimeout({ interactiveMs: 8000, batchExportMs: 60000, leaseHeartbeatIntervalMs: 5000, maxRetryAttempts: 3, deadLetterQueueName: 'worker-dlq-primary' });",
      }
    : i === 5
      ? { sign: " ", text: "" }
      : {
          sign: i % 3 === 0 ? " " : i % 3 === 1 ? "-" : "+",
          text: `  step_${i + 1}: enforceWorkerBudget(${8000 + i * 100}),`,
        },
);

function ReviewChangeFixture() {
  useScriptClock(() => {});
  const checks: readonly Check<string>[] = [
    {
      id: "build",
      name: "Build",
      source: "ci",
      outcome: "passed",
      coveredRevision: "r13",
      checkedAt: "2026-01-01T00:00:00Z",
    },
    {
      id: "tests",
      name: "Tests",
      source: "ci",
      outcome: "passed",
      coveredRevision: "r13",
      checkedAt: "2026-01-01T00:00:00Z",
    },
  ];
  return (
    <main className="kb-chat-script">
      <style>{SHELL_STYLES}</style>
      <Chat
        items={[{ id: "rev-change", role: "other" as const }]}
        getKey={(i) => i.id}
        getRole={(i) => i.role}
        renderItem={() => (
          <Chat.ReviewCard
            title="Tighten worker timeout budget"
            subject="worker.ts"
            baseRevision="r13"
            currentRevision="r13"
            nextRevision="r14"
            revisions={["r11", "r12", "r13"]}
            checks={checks}
            onApprove={() => ({ status: "applied" as const, actualRevision: "r14" })}
            onReject={() => ({ status: "rejected" as const })}
          >
            <Chat.Change lines={REVIEW_CHANGE_LINES} />
          </Chat.ReviewCard>
        )}
      />
    </main>
  );
}

export const ReviewChange: StoryObj<typeof ReviewChangeFixture> = {
  render: () => <ReviewChangeFixture />,
};

const LONG_ANSWER_PARAGRAPHS: readonly string[] = Array.from(
  { length: 20 },
  (_, i) =>
    `Paragraph ${i + 1}: tightening the worker pool timeout to eight seconds isolates stalled upstream reads while keeping checkpointed batch exports on their own queue class with independent retry budgets.`,
);

const TALL_QUESTION_PARAGRAPHS: readonly string[] = Array.from(
  { length: 5 },
  (_, i) =>
    `Question detail ${i + 1}: audit every queue class sharing the default lease table, check how rolling deploys drain active leases, and verify whether any alert threshold still assumes a single global timeout across all worker pools.`,
);

function LongAnswerStopFixture({
  tallQuestion = false,
}: {
  readonly tallQuestion?: boolean | undefined;
}) {
  const { clockMs } = useScriptClock(() => {});
  const items = useMemo<readonly ScriptTurn[]>(() => {
    const turns: ScriptTurn[] = [
      ...INITIAL_TURNS,
      {
        id: "long-q",
        role: "question",
        paragraphs: tallQuestion
          ? TALL_QUESTION_PARAGRAPHS
          : ["What changes when we tighten the worker timeout budget?"],
      },
    ];
    if (clockMs >= 250) {
      const count = clockMs >= 1000 ? 20 : clockMs >= 750 ? 16 : clockMs >= 500 ? 12 : 2;
      turns.push({
        id: "long-a",
        role: "answer",
        paragraphs: LONG_ANSWER_PARAGRAPHS.slice(0, count),
        busy: clockMs < 1250,
      });
    }
    return turns;
  }, [clockMs, tallQuestion]);

  return (
    <main className="kb-chat-script" data-clock-ms={clockMs}>
      <style>{SHELL_STYLES}</style>
      <Chat
        items={items}
        getKey={(item) => item.id}
        getRole={(item) => item.role}
        renderItem={(item) => (
          <article
            data-testid={item.id}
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

export const LongAnswerStop: StoryObj<typeof LongAnswerStopFixture> = {
  render: (args) => <LongAnswerStopFixture {...args} />,
};

export const LongAnswerStopTallQuestion: StoryObj<typeof LongAnswerStopFixture> = {
  args: { tallQuestion: true },
  render: (args) => <LongAnswerStopFixture {...args} />,
};

function HistoryRestoreFixture() {
  const [earlierLoaded, setEarlierLoaded] = useState(false);
  const { clockMs } = useScriptClock(() => setEarlierLoaded(false));
  const restored = clockMs >= 250;
  const items = useMemo<readonly ScriptTurn[]>(() => {
    if (!restored) return [];
    const base: ScriptTurn[] = [
      ...(earlierLoaded ? EARLIER_TURNS : []),
      ...INITIAL_TURNS.slice(0, 4),
    ];
    if (clockMs >= 500) {
      base.push({
        id: "live-turn-1",
        role: "question",
        paragraphs: ["Did the worker pool drain cleanly?"],
      });
    }
    return base;
  }, [clockMs, earlierLoaded, restored]);

  return (
    <main className="kb-chat-script" data-clock-ms={clockMs}>
      <style>{SHELL_STYLES}</style>
      <Chat
        items={items}
        getKey={(item) => item.id}
        getRole={(item) => item.role}
        historyStatus={restored ? "idle" : "loading"}
        earlierStatus={restored ? (earlierLoaded ? "none" : "idle") : "none"}
        onLoadEarlier={() => setEarlierLoaded(true)}
        renderItem={(item) => (
          <article
            data-testid={item.id}
            data-role={item.role}
            aria-label={item.role === "question" ? "You" : "Assistant"}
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

export const HistoryRestore: StoryObj<typeof HistoryRestoreFixture> = {
  render: () => <HistoryRestoreFixture />,
};

const DRIFT_BTNS = [
  ["Drift", "drifted"],
  ["Revert", "ready"],
  ["Start recheck", "running"],
  ["Finish recheck", "rechecked"],
] as const;

function DriftMotionFixture() {
  useScriptClock(() => {});
  const [phase, setPhase] = useState<(typeof DRIFT_BTNS)[number][1]>("ready");
  const done = phase === "rechecked";
  const checks: readonly Check<string>[] = ["Build", "Tests", "Lint", "Types"].map((name) => ({
    id: name.toLowerCase(),
    name,
    source: "ci",
    outcome: phase === "running" ? "running" : "passed",
    coveredRevision: done ? "r13" : "r12",
    checkedAt: "2026-01-01T00:00:00Z",
  }));
  return (
    <main className="kb-chat-script" data-phase={phase}>
      <style>{SHELL_STYLES}</style>
      <header className="kb-chat-script-bar">
        <h1>Drift motion</h1>
        {DRIFT_BTNS.map(([label, next]) => (
          <Button key={label} size="sm" variant="secondary" onClick={() => setPhase(next)}>
            {label}
          </Button>
        ))}
      </header>
      <h2 className="kb-chat-sr">Conversation</h2>
      <Chat
        items={[{ id: "rev-drift", role: "other" as const }]}
        getKey={(i) => i.id}
        getRole={(i) => i.role}
        renderItem={() => (
          <Chat.ReviewCard
            title="Tighten worker timeout budget"
            subject="worker.ts"
            baseRevision={done ? "r13" : "r12"}
            currentRevision={phase === "ready" ? "r12" : "r13"}
            nextRevision={done ? "r14" : "r13"}
            revisions={["r11", "r12", "r13"]}
            checks={checks}
            onApprove={() => ({ status: "applied" as const, actualRevision: "r14" })}
            onReject={() => ({ status: "rejected" as const })}
            onRecheck={() => setPhase("running")}
            onCompare={() => {}}
          />
        )}
      />
    </main>
  );
}

export const DriftMotion: StoryObj<typeof DriftMotionFixture> = {
  render: () => <DriftMotionFixture />,
};

type ReceiptKind = "none" | "unconfirmed" | "received" | "overdue" | "applied" | "conflict";

function ReceiptStatesFixture() {
  useScriptClock(() => {});
  const [state, setState] = useState<ReceiptKind>("none");
  const [sent, setSent] = useState<readonly string[]>([]);
  const checks: readonly Check<string>[] = ["Build", "Tests"].map((name) => ({
    id: name.toLowerCase(),
    name,
    source: "ci",
    outcome: "passed" as const,
    coveredRevision: "r12",
    checkedAt: "2026-01-01T00:00:00Z",
  }));
  const controls: readonly (readonly [string, ReceiptKind])[] = [
    ["Ready", "none"],
    ["Unconfirmed", "unconfirmed"],
    ["Received", "received"],
    ["Overdue", "overdue"],
    ["Applied", "applied"],
    ["Conflict", "conflict"],
  ];
  const receipt = state === "none" ? null : state === "overdue" ? "received" : state;
  const items = [
    { id: "rev-receipt", role: "other" as const, text: "" },
    ...sent.map((text, i) => ({ id: `msg-${i}`, role: "question" as const, text })),
  ];
  return (
    <main className="kb-chat-script" data-receipt-demo={state}>
      <style>{SHELL_STYLES}</style>
      <header className="kb-chat-script-bar">
        <h1>Receipt states</h1>
        {controls.map(([label, next]) => (
          <Button key={label} size="sm" variant="secondary" onClick={() => setState(next)}>
            {label}
          </Button>
        ))}
      </header>
      <h2 className="kb-chat-sr">Conversation</h2>
      <Chat
        items={items}
        getKey={(i) => i.id}
        getRole={(i) => i.role}
        footer={
          <Chat.Composer
            onSend={(payload) => {
              setSent((prev) => [...prev, payload.text]);
              return { status: "ok" as const };
            }}
          />
        }
        renderItem={(item) =>
          item.role === "other" ? (
            <Chat.ReviewCard
              title="Tighten worker timeout budget"
              subject="worker.ts"
              baseRevision="r12"
              currentRevision={state === "conflict" || state === "applied" ? "r13" : "r12"}
              nextRevision="r13"
              appliedRevision={state === "applied" ? "r13" : undefined}
              revisions={["r11", "r12", "r13"]}
              checks={checks}
              receipt={receipt}
              overdue={state === "overdue"}
              conflict={
                state === "conflict"
                  ? { what: "Worker timeout", yours: "8s", now: "12s" }
                  : undefined
              }
              appName="Workspace"
              onApprove={() => setState("unconfirmed")}
              onReject={() => {}}
              onCompare={() => {}}
              onCheckStatus={() => {}}
            >
              <Chat.Change lines={REVIEW_CHANGE_LINES.slice(0, 6)} />
            </Chat.ReviewCard>
          ) : (
            <article data-role="question" aria-label="You">
              <p>{item.text}</p>
            </article>
          )
        }
      />
    </main>
  );
}

export const ReceiptStates: StoryObj<typeof ReceiptStatesFixture> = {
  render: () => <ReceiptStatesFixture />,
};

function DetailStackList({ onInspect }: { readonly onInspect: (row: number) => void }) {
  const [openRow, setOpenRow] = useState<number | null>(null);
  return (
    <div style={{ display: "grid", gap: "var(--kb-space-2)" }}>
      {Array.from({ length: 12 }, (_, idx) => {
        const row = idx + 1;
        const open = openRow === row;
        return (
          <div
            key={row}
            style={{
              padding: "var(--kb-space-3)",
              border: "1px solid var(--kb-color-border)",
              borderRadius: "var(--kb-radius-md)",
            }}
          >
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={open}
              onClick={() => setOpenRow(open ? null : row)}
            >
              {`Row ${row}`}
            </Button>
            <p style={{ margin: "var(--kb-space-1) 0 0", color: "var(--kb-color-muted)" }}>
              {`Pending check summary for revision r${row}.`}
            </p>
            {open && (
              <div style={{ marginTop: "var(--kb-space-2)" }}>
                <Button variant="secondary" size="sm" onClick={() => onInspect(row)}>
                  {`Inspect check ${row}`}
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DetailStackFixture({ touch = false }: { readonly touch?: boolean | undefined }) {
  useScriptClock(() => {});
  const [stack, setStack] = useState<readonly ChatDetail[]>([]);
  const [draft, setDraft] = useState("");

  const pushCheck = (row: number) =>
    setStack((cur) => [
      ...cur,
      {
        key: `build-${row}`,
        title: `Build ${row}`,
        backTo: "waiting on you",
        content: <p>{`Detailed build output for row ${row} on revision r${row}.`}</p>,
      },
    ]);

  const toggleInbox = () =>
    setStack((cur) =>
      cur.length > 0
        ? []
        : [
            {
              key: "waiting",
              title: "Waiting on you",
              backTo: "chat",
              content: <DetailStackList onInspect={pushCheck} />,
            },
          ],
    );

  return (
    <main className="kb-chat-script">
      <style>{SHELL_STYLES}</style>
      <Chat
        touch={touch}
        items={[{ id: "turn-1", role: "other" as const }]}
        getKey={(i) => i.id}
        getRole={(i) => i.role}
        detail={stack}
        onCloseDetail={() => setStack((cur) => cur.slice(0, -1))}
        footer={
          <Chat.Composer value={draft} onValueChange={setDraft} onSend={() => setDraft("")} />
        }
        renderItem={() => (
          <div>
            <p>12 items are waiting on you.</p>
            <Button
              variant="secondary"
              size="sm"
              aria-expanded={stack.length > 0}
              onClick={toggleInbox}
            >
              Waiting on you
            </Button>
          </div>
        )}
      />
    </main>
  );
}

export const DetailStack: StoryObj<typeof DetailStackFixture> = {
  render: () => <DetailStackFixture />,
};

export const DetailStackTouch: StoryObj<typeof DetailStackFixture> = {
  render: () => <DetailStackFixture touch />,
};

interface PasteMessageItem {
  readonly id: string;
  readonly text: string;
  readonly pastes: readonly DraftPaste[];
}

function PasteChipsFixture() {
  useScriptClock(() => {});
  const [messages, setMessages] = useState<readonly PasteMessageItem[]>([]);
  const [openedId, setOpenedId] = useState<string>("");

  return (
    <main className="kb-chat-script" data-opened-paste={openedId}>
      <style>{SHELL_STYLES}</style>
      <Chat
        items={messages}
        getKey={(item) => item.id}
        getRole={() => "question"}
        footer={
          <Chat.Composer
            onOpenPaste={(paste) => setOpenedId(paste.id)}
            onSend={(payload) => {
              setMessages((cur) => [
                ...cur,
                { id: `msg-${cur.length + 1}`, text: payload.text, pastes: payload.pastes },
              ]);
              return { status: "ok" as const };
            }}
          />
        }
        renderItem={(item) => (
          <Chat.SentMessage
            text={item.text}
            pastes={item.pastes}
            onOpenPaste={(paste) => setOpenedId(paste.id)}
          />
        )}
      />
    </main>
  );
}

export const PasteChips: StoryObj<typeof PasteChipsFixture> = {
  render: () => <PasteChipsFixture />,
};

const SENT_PASTE_TEXT = Array.from(
  { length: 40 },
  (_, i) => `log ${i + 1}: worker lease heartbeat verified`,
).join("\n");

const PASTE_VIEW_ITEMS: readonly (
  | {
      readonly id: string;
      readonly role: "question";
      readonly text: string;
      readonly pastes?: readonly DraftPaste[] | undefined;
    }
  | { readonly id: string; readonly role: "answer"; readonly text: string }
)[] = [
  {
    id: "pv-q1",
    role: "question",
    text: "Summarize the queue retry policy before we adjust timeouts.",
  },
  {
    id: "pv-a1",
    role: "answer",
    text: "Interactive workers retry up to three times with exponential backoff while batch jobs stay on the dedicated sixty-second pool. ".repeat(
      4,
    ),
  },
  { id: "pv-q2", role: "question", text: "Did the lease heartbeat logs show any dropped workers?" },
  {
    id: "pv-a2",
    role: "answer",
    text: "No leases dropped during rolling deploys; all checkpoints flushed cleanly before worker shutdown completed. ".repeat(
      4,
    ),
  },
  {
    id: "pv-q3",
    role: "question",
    text: "Here is the captured worker lease trace.",
    pastes: [{ id: "sent-log-1", text: SENT_PASTE_TEXT, summary: "40 lines" }],
  },
  {
    id: "pv-a3",
    role: "answer",
    text: "Every heartbeat in the forty-line trace landed within the five-second window, confirming no stale worker leases remained after restart. ".repeat(
      6,
    ),
  },
];

function PasteViewFixture({ touch = false }: { readonly touch?: boolean | undefined }) {
  useScriptClock(() => {});
  const controller = useMemo(() => createDraftController(), []);
  const [openPaste, setOpenPaste] = useState<{
    readonly paste: DraftPaste;
    readonly sent: boolean;
  } | null>(null);
  const rootWrapRef = useRef<HTMLElement>(null);

  const detail: ChatDetail | null = openPaste
    ? {
        key: `paste-${openPaste.paste.id}`,
        title: "Pasted text",
        backTo: "message",
        sheet: true,
        returnFocusTo: `paste-${openPaste.paste.id}`,
        content: (
          <Chat.PasteView
            paste={openPaste.paste}
            sent={openPaste.sent}
            onRemove={(id) => {
              controller.removePaste(id);
              setOpenPaste(null);
            }}
            onPutInMessage={(id) => {
              const field =
                rootWrapRef.current?.querySelector<HTMLTextAreaElement>(".kb-chat-well textarea");
              const nextCursor = controller.inlinePaste(id, field?.selectionStart);
              setOpenPaste(null);
              if (nextCursor !== null) {
                requestAnimationFrame(() => {
                  const el =
                    rootWrapRef.current?.querySelector<HTMLTextAreaElement>(
                      ".kb-chat-well textarea",
                    );
                  el?.focus({ preventScroll: true });
                  el?.setSelectionRange(nextCursor, nextCursor);
                });
              }
            }}
          />
        ),
      }
    : null;

  return (
    <main ref={rootWrapRef} className="kb-chat-script">
      <style>{SHELL_STYLES}</style>
      <Chat
        touch={touch}
        items={PASTE_VIEW_ITEMS}
        getKey={(item) => item.id}
        getRole={(item) => item.role}
        detail={detail}
        onCloseDetail={() => setOpenPaste(null)}
        footer={
          <Chat.Composer
            controller={controller}
            onOpenPaste={(paste) => setOpenPaste({ paste, sent: false })}
            onSend={() => ({ status: "ok" as const })}
          />
        }
        renderItem={(item) =>
          item.role === "question" ? (
            <Chat.SentMessage
              text={item.text}
              pastes={item.pastes}
              onOpenPaste={(paste) => setOpenPaste({ paste, sent: true })}
            />
          ) : (
            <article aria-label="Assistant">
              <p>{item.text}</p>
            </article>
          )
        }
      />
    </main>
  );
}

export const PasteView: StoryObj<typeof PasteViewFixture> = {
  render: () => <PasteViewFixture />,
};

export const PasteViewTouch: StoryObj<typeof PasteViewFixture> = {
  render: () => <PasteViewFixture touch />,
};
