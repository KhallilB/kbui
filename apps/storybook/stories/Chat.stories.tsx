import {
  type ActivityGroupProps,
  type ActivityStep,
  type ChangeLine,
  Chat,
  type ChatDetail,
  type Check,
  type ReturnSnapshot,
  type ReviewCardProps,
} from "@kb.ui/chat";
import "@kb.ui/chat/styles.css";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

type ChatState =
  | "fresh"
  | "stale"
  | "failed"
  | "unknown"
  | "conflict"
  | "empty"
  | "narrow"
  | "wide"
  | "touch";

type ChatTurn =
  | {
      readonly id: string;
      readonly role: "question" | "answer";
      readonly text: string;
      readonly code?: string | undefined;
    }
  | { readonly id: string; readonly role: "other"; readonly kind: "activity" | "review" };

const REVISIONS = ["r11", "r12", "r13"] as const;
const CHECKED_AT = "2026-01-01T00:00:00Z";
const STARTERS = [
  "Audit queue classes sharing the default lease table",
  "Summarize graceful shutdown lease handoffs",
  "Check which tests cover revision r13",
] as const;
const CHANGE_LINES: readonly ChangeLine[] = [
  { sign: " ", text: "export function resolvePoolTimeout(input: PoolConfig) {" },
  { sign: "-", text: "  const interactiveMs = input.timeoutMs ?? 15000;" },
  { sign: "+", text: "  const interactiveMs = input.timeoutMs ?? 8000;" },
  { sign: "+", text: "  const batchExportMs = input.batchExportMs ?? 60000;" },
  ...Array.from({ length: 13 }, (_, i) => ({
    sign: " " as const,
    text: `  step_${i + 1}: enforceWorkerBudget(${8000 + i * 100}),`,
  })),
  { sign: " ", text: "}" },
];
const LAST_SEEN: ReturnSnapshot<string> = { revision: "r12", pendingDecisions: [], updates: [] };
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
const SHELL_STYLES = [
  ".kb-chat-story{display:flex;flex-direction:column;height:100dvh;box-sizing:border-box;background:var(--kb-color-bg);color:var(--kb-color-fg);font-family:var(--kb-font-sans)}",
  ".kb-chat-story[data-frame='narrow']{width:360px;max-width:100%}",
  ".kb-chat-story[data-frame='wide']{width:960px}",
  ".kb-chat-story>.kb-chat{flex:1 1 auto;min-height:0}",
  ".kb-chat-story article p{margin:0}",
].join("\n");

interface StateConfig {
  readonly review: Partial<ReviewCardProps<string>> &
    Pick<ReviewCardProps<string>, "baseRevision" | "currentRevision">;
  readonly showReturnHeader?: boolean | undefined;
  readonly activity: ActivityGroupProps;
}

const ck = (
  id: string,
  name: string,
  outcome: Check<string>["outcome"],
  coveredRevision: string | null,
): Check<string> => ({ id, name, source: "ci", outcome, coveredRevision, checkedAt: CHECKED_AT });
const pair = (
  rev: string,
  outcome: Check<string>["outcome"] = "passed",
  testsRev: string | null = rev,
) => [ck("build", "Build", "passed", rev), ck("tests", "Tests", outcome, testsRev)];
const step = (id: string, label: string, outcome: ActivityStep["outcome"]): ActivityStep => ({
  id,
  label,
  outcome,
});
const BASE_REVIEW: StateConfig["review"] = {
  baseRevision: "r13",
  currentRevision: "r13",
  nextRevision: "r14",
  checks: pair("r13"),
};
const BASE_ACTIVITY: ActivityGroupProps = {
  phase: "done",
  summary: "Checked 2 worker files",
  steps: [
    step("s1", "Read worker pool config", "passed"),
    step("s2", "Verify lease heartbeat", "passed"),
  ],
};
const BASE_CFG: StateConfig = { review: BASE_REVIEW, activity: BASE_ACTIVITY };
const STALE_CFG: StateConfig = {
  review: { ...BASE_REVIEW, baseRevision: "r12", checks: pair("r12") },
  activity: BASE_ACTIVITY,
  showReturnHeader: true,
};
const CONFIGS: Record<ChatState, StateConfig> = {
  fresh: BASE_CFG,
  empty: BASE_CFG,
  wide: { ...BASE_CFG, showReturnHeader: true },
  stale: STALE_CFG,
  narrow: STALE_CFG,
  touch: STALE_CFG,
  failed: {
    review: {
      ...BASE_REVIEW,
      checks: pair("r13", "failed"),
      failureReason: "Lease expiry test exceeded the 8s timeout budget.",
    },
    activity: {
      phase: "done",
      summary: "Ran 2 verification steps",
      steps: [
        step("s1", "Compile worker package", "passed"),
        step("s2", "Run lease expiry suite", "failed"),
      ],
    },
  },
  unknown: {
    review: { baseRevision: "r12", currentRevision: null, checks: pair("r12", "unknown", null) },
    activity: {
      phase: "stopped",
      summary: "Stopped",
      nothingChanged: true,
      steps: [
        step("s1", "Read worker pool config", "passed"),
        step("s2", "Query host revision", "unknown"),
      ],
    },
  },
  conflict: {
    ...STALE_CFG,
    review: {
      ...STALE_CFG.review,
      receipt: "conflict",
      conflict: { what: "Worker timeout budget", yours: "8s", now: "12s" },
    },
  },
};

const TURNS: readonly ChatTurn[] = [
  {
    id: "q-1",
    role: "question",
    text: "Tighten the interactive worker timeout to 8s without affecting batch exports.",
  },
  { id: "act-1", role: "other", kind: "activity" },
  {
    id: "a-1",
    role: "answer",
    text: "Interactive jobs now use an 8s timeout while batch exports keep a dedicated 60s queue class.",
  },
  { id: "rev-1", role: "other", kind: "review" },
];
const TOUCH_TURNS: readonly ChatTurn[] = [
  {
    id: "q-0",
    role: "question",
    text: "Review the queue worker retry limits, lease heartbeats, and dead-letter replay bounds before we adjust the timeout budget across interactive and batch export pools. Include every timeout default and verify that rolling deploys finish in-flight checkpoints cleanly without duplicating writes.",
  },
  {
    id: "a-0",
    role: "answer",
    text: "The worker pool runs up to four concurrent jobs per host with exponential backoff and a dedicated replay queue for failed leases.",
    code: "export const DEFAULT_WORKER_POOL_TIMEOUT_BUDGET_CONFIG = { interactiveTimeoutMs: 8000, batchExportTimeoutMs: 60000, heartbeatIntervalMs: 5000 };",
  },
  ...TURNS,
];
const TOUCH_FILES = [{ id: "f-1", name: "worker.ts" }] as const;
const WELCOME = "Ask about worker pool budgets, queues, or pending reviews.";
function ChatStateFixture({ state }: { readonly state: ChatState }) {
  const cfg = CONFIGS[state];
  const [draft, setDraft] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const [detail, setDetail] = useState<ChatDetail | null>(null);
  const [files, setFiles] = useState<readonly { readonly id: string; readonly name: string }[]>(
    () => (state === "touch" ? TOUCH_FILES : []),
  );
  const empty = state === "empty";
  const touch = state === "touch";
  const show = (title: string, text: string) =>
    setDetail({ title, backTo: "review", content: <p>{text}</p> });
  const header = cfg.showReturnHeader ? (
    <Chat.ReturnHeader
      lastSeen={LAST_SEEN}
      current={MOVED_SNAPSHOT}
      visible={!dismissed}
      ruler={{
        revisions: REVISIONS,
        coveredRevision: cfg.review.baseRevision,
        currentRevision: cfg.review.currentRevision,
      }}
      onShowReview={() => show("Compare", "Revision r13 updated worker defaults.")}
      onDismiss={() => setDismissed(true)}
    />
  ) : undefined;
  const footer = (
    <Chat.Composer
      value={draft}
      onValueChange={setDraft}
      files={touch ? files : undefined}
      onRemoveFile={touch ? (id) => setFiles((prev) => prev.filter((f) => f.id !== id)) : undefined}
      onSend={() => {
        setDraft("");
        return { status: "ok" as const };
      }}
    />
  );

  return (
    <main
      className="kb-chat-story"
      data-state={state}
      data-frame={state === "narrow" || state === "wide" ? state : undefined}
    >
      <style>{SHELL_STYLES}</style>
      <h1 className="kb-chat-sr">{`KB Chat ${state} state`}</h1>
      <h2 className="kb-chat-sr">Conversation</h2>
      <Chat
        touch={touch}
        items={empty ? [] : touch ? TOUCH_TURNS : TURNS}
        getKey={(item) => item.id}
        getRole={(item) => item.role}
        detail={detail}
        onCloseDetail={() => setDetail(null)}
        welcome={empty ? WELCOME : undefined}
        starters={empty ? STARTERS : undefined}
        onSelectStarter={(s) => setDraft((prev) => (prev ? `${prev} ${s}` : s))}
        header={header}
        footer={footer}
        renderItem={(item) => {
          if (item.role === "other") {
            return item.kind === "activity" ? (
              <Chat.ActivityGroup {...cfg.activity} />
            ) : (
              <Chat.ReviewCard
                {...cfg.review}
                title="Tighten worker timeout budget"
                subject="worker.ts"
                revisions={REVISIONS}
                onApprove={() => ({ status: "applied" as const, actualRevision: "r14" })}
                onReject={() => ({ status: "rejected" as const })}
                onRecheck={() => {}}
                onCompare={() => show("Compare", "Comparing changes against current revision.")}
                onInspect={(c) =>
                  show(c?.check.name ?? "Check", `Result: ${c?.check.outcome ?? "unknown"}.`)
                }
              >
                <Chat.Change lines={CHANGE_LINES} />
              </Chat.ReviewCard>
            );
          }
          if (touch && item.role === "question") {
            return <Chat.SentMessage text={item.text} />;
          }
          return (
            <article aria-label={item.role === "question" ? "You" : "Assistant"}>
              <p>{item.text}</p>
              {item.code && (
                <pre>
                  <code>{item.code}</code>
                </pre>
              )}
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

async function assertReview(
  el: HTMLElement,
  attrs: Record<string, string>,
  applyDisabled: boolean,
  texts: readonly RegExp[] = [],
) {
  const review = within(el).getByRole("region", { name: "Tighten worker timeout budget" });
  for (const [k, v] of Object.entries(attrs)) await expect(review).toHaveAttribute(k, v);
  const apply = within(el).getByRole("button", { name: "Apply" });
  if (applyDisabled) await expect(apply).toHaveAttribute("aria-disabled", "true");
  else await expect(apply).not.toHaveAttribute("aria-disabled", "true");
  for (const pattern of texts) await expect(within(el).getByText(pattern)).toBeVisible();
}

async function assertLayout(
  el: HTMLElement,
  layout: "narrow" | "wide",
  drift: string,
  applyDisabled: boolean,
) {
  const canvas = within(el);
  const root = el.querySelector<HTMLElement>(".kb-chat");
  await expect(root).not.toBeNull();
  await waitFor(() => expect(root).toHaveAttribute("data-layout", layout));
  await assertReview(el, { "data-drift": drift }, applyDisabled);
  await expect(canvas.getByRole("textbox", { name: "Message" })).toBeVisible();
}
export const Fresh: Story = {
  args: { state: "fresh" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await assertReview(
      canvasElement,
      { "data-drift": "current", "data-freshness": "fresh", "data-outcome": "passed" },
      false,
      [/Checks passed on revision r13\./, /That’s the one you’re looking at\./],
    );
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
    await assertReview(
      canvasElement,
      { "data-drift": "drifted", "data-freshness": "stale" },
      true,
      [/You’re looking at r13\./],
    );
    await expect(canvas.getAllByText(/Stale, passed on/)).toHaveLength(2);
    await expect(canvas.getByRole("button", { name: "Compare" })).toBeVisible();
  },
};
export const Failed: Story = {
  args: { state: "failed" },
  play: async ({ canvasElement }) => {
    await assertReview(
      canvasElement,
      { "data-freshness": "fresh", "data-outcome": "failed" },
      true,
      [/Tests failed on revision r13\./, /Failed on/, /1 failed/],
    );
    await expect(within(canvasElement).getByRole("button", { name: "Inspect" })).toBeVisible();
  },
};
export const Unknown: Story = {
  args: { state: "unknown" },
  play: async ({ canvasElement }) => {
    await assertReview(
      canvasElement,
      { "data-drift": "unknown", "data-freshness": "unknown" },
      true,
      [/The current revision isn’t known\./],
    );
    await expect(
      within(canvasElement).getByRole("button", { name: /Tests\s+Not known/ }),
    ).toBeVisible();
  },
};
export const Conflict: Story = {
  args: { state: "conflict" },
  play: async ({ canvasElement }) => {
    await assertReview(canvasElement, { "data-receipt": "conflict" }, true, [
      /Not applied\. Revision r13 got there first\./,
      /Nothing was overwritten\./,
      /Worker timeout budget/,
    ]);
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
    await assertLayout(canvasElement, "narrow", "drifted", true);
    const scroller = canvasElement.querySelector<HTMLElement>(".kb-chat-scroll");
    if (scroller) await expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth + 1);
  },
};
export const Wide: Story = {
  args: { state: "wide" },
  play: async ({ canvasElement }) => {
    await assertLayout(canvasElement, "wide", "current", false);
    await waitFor(() =>
      expect(within(canvasElement).getByRole("region", { name: "Since you left" })).toBeVisible(),
    );
  },
};
export const Touch: Story = {
  args: { state: "touch" },
  play: async ({ canvasElement }) => {
    await assertLayout(canvasElement, "narrow", "drifted", true);
    const root = canvasElement.querySelector<HTMLElement>(".kb-chat");
    await expect(root).toHaveAttribute("data-touch", "true");
  },
};
