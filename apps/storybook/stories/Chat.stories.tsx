import {
  type ActivityPhase,
  type ActivityStep,
  type ChangeLine,
  Chat,
  type ChatDetail,
  type Check,
  type ReceiptStatus,
  type ReturnSnapshot,
  type ReviewConflictDetail,
} from "@kb.ui/chat";
import "@kb.ui/chat/styles.css";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

type ChatState =
  | "fresh"
  | "stale"
  | "failed"
  | "unknown"
  | "conflict"
  | "empty"
  | "narrow"
  | "wide";

type ChatTurn =
  | { readonly id: string; readonly role: "question" | "answer"; readonly text: string }
  | {
      readonly id: string;
      readonly role: "other";
      readonly kind: "activity";
      readonly phase: ActivityPhase;
      readonly summary: string;
      readonly steps: readonly ActivityStep[];
      readonly nothingChanged?: boolean | undefined;
    }
  | { readonly id: string; readonly role: "other"; readonly kind: "review" };

const REVISIONS = ["r11", "r12", "r13"] as const;

const CHANGE_LINES: readonly ChangeLine[] = [
  { sign: " ", text: "export function resolvePoolTimeout(input: PoolConfig) {" },
  { sign: "-", text: "  const interactiveMs = input.timeoutMs ?? 15000;" },
  { sign: "+", text: "  const interactiveMs = input.timeoutMs ?? 8000;" },
  { sign: "+", text: "  const batchExportMs = input.batchExportMs ?? 60000;" },
  { sign: " ", text: "  const heartbeatMs = Math.min(interactiveMs, 5000);" },
  { sign: " ", text: "  const leaseExpiryMs = heartbeatMs * 3;" },
  { sign: " ", text: "  const maxRetryAttempts = input.maxRetries ?? 3;" },
  { sign: " ", text: "  const backoffMs = [250, 1000, 4000] as const;" },
  { sign: "-", text: "  return { interactiveMs, heartbeatMs, leaseExpiryMs };" },
  { sign: "+", text: "  return { interactiveMs, batchExportMs, heartbeatMs, leaseExpiryMs," },
  { sign: "+", text: "    maxRetryAttempts, backoffMs };" },
  { sign: " ", text: "}" },
  { sign: " ", text: "export function selectQueueClass(job: JobKind) {" },
  { sign: "+", text: '  if (job === "export") return "batch-export";' },
  { sign: "+", text: '  if (job === "replay") return "dead-letter-replay";' },
  { sign: " ", text: '  return "interactive";' },
  { sign: " ", text: "}" },
  { sign: " ", text: "// Verified against worker lease table schema v4." },
];

const LAST_SEEN: ReturnSnapshot<string> = {
  revision: "r12",
  pendingDecisions: [],
  updates: [],
};

const MOVED_SNAPSHOT: ReturnSnapshot<string> = {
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

const STARTERS = [
  "Audit queue classes sharing the default lease table",
  "Summarize graceful shutdown lease handoffs",
  "Check which tests cover revision r13",
] as const;

const SHELL_STYLES = [
  ".kb-chat-story{display:flex;flex-direction:column;height:100dvh;box-sizing:border-box;background:var(--kb-color-bg);color:var(--kb-color-fg);font-family:var(--kb-font-sans)}",
  ".kb-chat-story[data-frame='narrow']{width:360px;max-width:100%}",
  ".kb-chat-story[data-frame='wide']{width:960px}",
  ".kb-chat-story>.kb-chat{flex:1 1 auto;min-height:0}",
  ".kb-chat-story article p{margin:0}",
].join("\n");

interface StateConfig {
  readonly baseRevision: string | null;
  readonly currentRevision: string | null;
  readonly nextRevision?: string | undefined;
  readonly checks: readonly Check<string>[];
  readonly receipt?: ReceiptStatus | undefined;
  readonly conflict?: ReviewConflictDetail | undefined;
  readonly failureReason?: string | undefined;
  readonly showReturnHeader?: boolean | undefined;
  readonly activityPhase: ActivityPhase;
  readonly activitySummary: string;
  readonly activitySteps: readonly ActivityStep[];
  readonly nothingChanged?: boolean | undefined;
}

const CHECKED_AT = "2026-01-01T00:00:00Z";
const DEFAULT_STEPS: readonly ActivityStep[] = [
  { id: "s1", label: "Read worker pool config", outcome: "passed" },
  { id: "s2", label: "Verify lease heartbeat interval", outcome: "passed" },
];
const makeCheck = (
  id: string,
  name: string,
  outcome: Check<string>["outcome"],
  coveredRevision: string | null,
): Check<string> => ({ id, name, source: "ci", outcome, coveredRevision, checkedAt: CHECKED_AT });

const BASE_CONFIG: StateConfig = {
  baseRevision: "r13",
  currentRevision: "r13",
  nextRevision: "r14",
  checks: [
    makeCheck("build", "Build", "passed", "r13"),
    makeCheck("tests", "Tests", "passed", "r13"),
  ],
  activityPhase: "done",
  activitySummary: "Checked 2 worker files",
  activitySteps: DEFAULT_STEPS,
};

const STALE_CHECKS: readonly Check<string>[] = [
  makeCheck("build", "Build", "passed", "r12"),
  makeCheck("tests", "Tests", "passed", "r12"),
];

function configFor(state: ChatState): StateConfig {
  switch (state) {
    case "stale":
    case "narrow":
      return { ...BASE_CONFIG, baseRevision: "r12", checks: STALE_CHECKS, showReturnHeader: true };
    case "failed":
      return {
        ...BASE_CONFIG,
        checks: [
          makeCheck("build", "Build", "passed", "r13"),
          makeCheck("tests", "Tests", "failed", "r13"),
        ],
        failureReason: "Lease expiry test exceeded the 8s timeout budget.",
        activitySummary: "Ran 2 verification steps",
        activitySteps: [
          { id: "s1", label: "Compile worker package", outcome: "passed" },
          { id: "s2", label: "Run lease expiry suite", outcome: "failed" },
        ],
      };
    case "unknown":
      return {
        ...BASE_CONFIG,
        baseRevision: "r12",
        currentRevision: null,
        nextRevision: undefined,
        checks: [
          makeCheck("build", "Build", "passed", "r12"),
          makeCheck("tests", "Tests", "unknown", null),
        ],
        activityPhase: "stopped",
        activitySummary: "Stopped",
        nothingChanged: true,
        activitySteps: [
          { id: "s1", label: "Read worker pool config", outcome: "passed" },
          { id: "s2", label: "Query current host revision", outcome: "unknown" },
        ],
      };
    case "conflict":
      return {
        ...BASE_CONFIG,
        baseRevision: "r12",
        receipt: "conflict",
        conflict: { what: "Worker timeout budget", yours: "8s", now: "12s" },
        checks: STALE_CHECKS,
        showReturnHeader: true,
      };
    case "wide":
      return { ...BASE_CONFIG, showReturnHeader: true };
    case "fresh":
    case "empty":
      return BASE_CONFIG;
  }
}

function ChatStateFixture({ state }: { readonly state: ChatState }) {
  const cfg = useMemo(() => configFor(state), [state]);
  const [draft, setDraft] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const [detail, setDetail] = useState<ChatDetail | null>(null);

  const items = useMemo<readonly ChatTurn[]>(() => {
    if (state === "empty") return [];
    return [
      {
        id: "q-1",
        role: "question",
        text: "Tighten the interactive worker timeout to 8s without affecting batch exports.",
      },
      {
        id: "act-1",
        role: "other",
        kind: "activity",
        phase: cfg.activityPhase,
        summary: cfg.activitySummary,
        steps: cfg.activitySteps,
        nothingChanged: cfg.nothingChanged,
      },
      {
        id: "a-1",
        role: "answer",
        text: "Interactive jobs now use an 8s timeout while batch exports keep a dedicated 60s queue class.",
      },
      { id: "rev-1", role: "other", kind: "review" },
    ];
  }, [cfg, state]);

  const frame = state === "narrow" || state === "wide" ? state : undefined;

  return (
    <main className="kb-chat-story" data-state={state} data-frame={frame}>
      <style>{SHELL_STYLES}</style>
      <h1 className="kb-chat-sr">{`KB Chat ${state} state`}</h1>
      <h2 className="kb-chat-sr">Conversation</h2>
      <Chat
        items={items}
        getKey={(item) => item.id}
        getRole={(item) => item.role}
        detail={detail}
        onCloseDetail={() => setDetail(null)}
        welcome={
          state === "empty"
            ? "Ask about worker pool budgets, queues, or pending reviews."
            : undefined
        }
        starters={state === "empty" ? STARTERS : undefined}
        onSelectStarter={(starter) => setDraft((prev) => (prev ? `${prev} ${starter}` : starter))}
        header={
          cfg.showReturnHeader ? (
            <Chat.ReturnHeader
              lastSeen={LAST_SEEN}
              current={MOVED_SNAPSHOT}
              visible={!dismissed}
              ruler={{
                revisions: REVISIONS,
                coveredRevision: cfg.baseRevision,
                currentRevision: cfg.currentRevision,
              }}
              onShowReview={() =>
                setDetail({
                  title: "Compare",
                  backTo: "review",
                  content: <p>Revision r13 updated worker defaults after checks ran on r12.</p>,
                })
              }
              onDismiss={() => setDismissed(true)}
            />
          ) : undefined
        }
        footer={
          <Chat.Composer
            value={draft}
            onValueChange={setDraft}
            onSend={() => {
              setDraft("");
              return { status: "ok" as const };
            }}
          />
        }
        renderItem={(item) => {
          if (item.role === "other" && item.kind === "activity") {
            return (
              <Chat.ActivityGroup
                phase={item.phase}
                summary={item.summary}
                steps={item.steps}
                nothingChanged={item.nothingChanged}
              />
            );
          }
          if (item.role === "other" && item.kind === "review") {
            return (
              <Chat.ReviewCard
                title="Tighten worker timeout budget"
                subject="worker.ts"
                baseRevision={cfg.baseRevision}
                currentRevision={cfg.currentRevision}
                nextRevision={cfg.nextRevision}
                revisions={REVISIONS}
                checks={cfg.checks}
                receipt={cfg.receipt}
                conflict={cfg.conflict}
                failureReason={cfg.failureReason}
                onApprove={() => ({ status: "applied" as const, actualRevision: "r14" })}
                onReject={() => ({ status: "rejected" as const })}
                onRecheck={() => {}}
                onCompare={() =>
                  setDetail({
                    title: "Compare",
                    backTo: "review",
                    content: <p>Comparing worker timeout changes against current revision.</p>,
                  })
                }
                onInspect={(check) =>
                  setDetail({
                    title: check?.check.name ?? "Check",
                    backTo: "review",
                    content: <p>{`Result: ${check?.check.outcome ?? "unknown"}.`}</p>,
                  })
                }
              >
                <Chat.Change lines={CHANGE_LINES} />
              </Chat.ReviewCard>
            );
          }
          return (
            <article aria-label={item.role === "question" ? "You" : "Assistant"}>
              <p>{item.text}</p>
            </article>
          );
        }}
      />
    </main>
  );
}

const meta = {
  title: "Site/Chat",
  component: ChatStateFixture,
  tags: ["forced-colors"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof ChatStateFixture>;

export default meta;
type Story = StoryObj<typeof meta>;

const reviewRegion = (el: HTMLElement) =>
  within(el).getByRole("region", { name: "Tighten worker timeout budget" });
const applyButton = (el: HTMLElement) => within(el).getByRole("button", { name: "Apply" });

export const Fresh: Story = {
  args: { state: "fresh" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const review = reviewRegion(canvasElement);
    await expect(review).toHaveAttribute("data-drift", "current");
    await expect(review).toHaveAttribute("data-freshness", "fresh");
    await expect(review).toHaveAttribute("data-outcome", "passed");
    await expect(canvas.getByText(/Checks passed on revision r13\./)).toBeVisible();
    await expect(canvas.getByText(/That’s the one you’re looking at\./)).toBeVisible();
    await expect(applyButton(canvasElement)).not.toHaveAttribute("aria-disabled", "true");
    await userEvent.click(canvas.getByRole("button", { name: "Show all 18 lines" }));
    await expect(canvas.getByRole("button", { name: "Show first 12 lines" })).toBeVisible();
  },
};

export const Stale: Story = {
  args: { state: "stale" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() =>
      expect(canvas.getByRole("region", { name: "Since you left" })).toBeVisible(),
    );
    const review = reviewRegion(canvasElement);
    await expect(review).toHaveAttribute("data-drift", "drifted");
    await expect(review).toHaveAttribute("data-freshness", "stale");
    await expect(canvas.getByText(/You’re looking at r13\./)).toBeVisible();
    await expect(canvas.getAllByText(/Stale, passed on/)).toHaveLength(2);
    await expect(applyButton(canvasElement)).toHaveAttribute("aria-disabled", "true");
    await expect(canvas.getByRole("button", { name: "Compare" })).toBeVisible();
  },
};

export const Failed: Story = {
  args: { state: "failed" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const review = reviewRegion(canvasElement);
    await expect(review).toHaveAttribute("data-freshness", "fresh");
    await expect(review).toHaveAttribute("data-outcome", "failed");
    await expect(canvas.getByText(/Tests failed on revision r13\./)).toBeVisible();
    await expect(canvas.getByText(/Failed on/)).toBeVisible();
    await expect(canvas.getByText(/1 failed/)).toBeVisible();
    await expect(applyButton(canvasElement)).toHaveAttribute("aria-disabled", "true");
    await expect(canvas.getByRole("button", { name: "Inspect" })).toBeVisible();
  },
};

export const Unknown: Story = {
  args: { state: "unknown" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const review = reviewRegion(canvasElement);
    await expect(review).toHaveAttribute("data-drift", "unknown");
    await expect(review).toHaveAttribute("data-freshness", "unknown");
    await expect(canvas.getByText(/The current revision isn’t known\./)).toBeVisible();
    await expect(canvas.getByRole("button", { name: /Tests\s+Not known/ })).toBeVisible();
    await expect(applyButton(canvasElement)).toHaveAttribute("aria-disabled", "true");
  },
};

export const Conflict: Story = {
  args: { state: "conflict" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const review = reviewRegion(canvasElement);
    await expect(review).toHaveAttribute("data-receipt", "conflict");
    await expect(canvas.getByText(/Not applied\. Revision r13 got there first\./)).toBeVisible();
    await expect(canvas.getByText(/Nothing was overwritten\./)).toBeVisible();
    await expect(canvas.getByText("Worker timeout budget")).toBeVisible();
    await expect(applyButton(canvasElement)).toHaveAttribute("aria-disabled", "true");
  },
};

export const Empty: Story = {
  args: { state: "empty" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Ask about worker pool budgets/)).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: STARTERS[0] }));
    await expect(canvas.getByRole("textbox", { name: "Message" })).toHaveValue(STARTERS[0]);
  },
};

export const Narrow: Story = {
  args: { state: "narrow" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const root = canvasElement.querySelector<HTMLElement>(".kb-chat");
    await expect(root).not.toBeNull();
    await waitFor(() => expect(root).toHaveAttribute("data-layout", "narrow"));
    await expect(reviewRegion(canvasElement)).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "Message" })).toBeVisible();
    const scroller = canvasElement.querySelector<HTMLElement>(".kb-chat-scroll");
    await expect(scroller).not.toBeNull();
    if (!scroller) return;
    await expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth + 1);
  },
};

export const Wide: Story = {
  args: { state: "wide" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const root = canvasElement.querySelector<HTMLElement>(".kb-chat");
    await expect(root).not.toBeNull();
    await waitFor(() => expect(root).toHaveAttribute("data-layout", "wide"));
    await waitFor(() =>
      expect(canvas.getByRole("region", { name: "Since you left" })).toBeVisible(),
    );
    await expect(reviewRegion(canvasElement)).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "Message" })).toBeVisible();
  },
};
