import { Chat } from "@kb.ui/chat";
import "@kb.ui/chat/styles.css";
import { Code, CodeBlock } from "@kb.ui/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

const TURNS = [
  { id: "q-prose", role: "question" },
  { id: "a-prose", role: "answer" },
  { id: "r-prose", role: "other" },
] as const;

const LONG_CODE = [
  "export function partitionPendingItems(items: readonly PendingItem[], maxBatchSize: number, fallbackGroupName = 'unassigned-work-queue') {",
  ...Array.from(
    { length: 34 },
    (_, i) =>
      `  const stage${String(i + 1).padStart(2, "0")} = items.filter((entry) => entry.priority === ${i % 4} && entry.ownerGroup !== fallbackGroupName);`,
  ),
  "  return { total: items.length, maxBatchSize, fallbackGroupName };",
  "}",
].join("\n");

const SHORT_SNIPPET = `const lastBlocker = (item: WorkItem) =>
  item.blockers.toSorted((a, b) => b.due - a.due).at(0)?.id ?? "unblocked";

export function waitingGroups(items: readonly WorkItem[]) {
  const groups = Map.groupBy(items, lastBlocker);
  return [...groups]
    .map(([id, waiting]) => ({ id, waiting }))
    .toSorted((a, b) => b.waiting.length - a.waiting.length || a.id.localeCompare(b.id));
}`;

const SHELL_STYLES = [
  ".kb-chat-prose-fixture{display:flex;flex-direction:column;height:100dvh;box-sizing:border-box;background:var(--kb-color-bg);color:var(--kb-color-fg);font-family:var(--kb-font-sans)}",
  ".kb-chat-prose-fixture>.kb-chat{flex:1 1 auto;min-height:0}",
  ".host-override-heading{margin-top:2px;font-size:20px;font-weight:400}",
  ".host-override-p{margin-top:2px;font-size:18px}",
].join("\n");

function AnswerProseFixture({ touch = false }: { readonly touch?: boolean | undefined }) {
  const [draft, setDraft] = useState("");
  return (
    <main className="kb-chat-prose-fixture">
      <style>{SHELL_STYLES}</style>
      <Chat
        touch={touch}
        items={TURNS}
        getKey={(item) => item.id}
        getRole={(item) => item.role}
        footer={
          <Chat.Composer value={draft} onValueChange={setDraft} onSend={() => setDraft("")} />
        }
        renderItem={(item) => {
          if (item.role === "question") {
            return (
              <div data-testid="question-item">
                <p data-testid="question-p">
                  Group waiting items by blocker and show the updated helper in{" "}
                  <code data-testid="question-code">group.ts</code>.
                </p>
              </div>
            );
          }
          if (item.role === "other") {
            return (
              <Chat.ReviewCard
                title="Group waiting items"
                subject="group.ts"
                baseRevision="r12"
                currentRevision="r12"
                revisions={["r11", "r12"]}
                checks={[
                  {
                    id: "tests",
                    name: "Tests",
                    outcome: "passed",
                    coveredRevision: "r12",
                    checkedAt: "2026-01-01T00:00:00Z",
                    source: "tool",
                  },
                ]}
                onApprove={() => {}}
                onReject={() => {}}
              />
            );
          }
          return (
            <article data-testid="answer-item" aria-label="Assistant">
              <p data-testid="prose-p-first">
                Waiting items are now grouped by the blocker they wait on, largest group first. Only
                the waiting list changed, and all of it lives in{" "}
                <code data-testid="prose-inline-code">group.ts</code>.
              </p>
              <p data-testid="prose-p-second">
                Groups of the same size are ordered by identifier in{" "}
                <Code data-testid="prose-kb-code">waitingGroups</Code> so equal groups stay stable
                across refreshes.
              </p>
              <h1 data-testid="prose-h1">Summary heading</h1>
              <p data-testid="prose-p-after-h1">Follows heading one with tight spacing.</p>
              <h2 data-testid="prose-h2">Ordering rules</h2>
              <ul data-testid="prose-ul">
                <li>
                  <strong data-testid="prose-strong">Two blockers.</strong> Each item appears once,
                  under the blocker that clears last.
                </li>
                <li>
                  <strong>Empty groups.</strong> Groups with no waiting items are omitted.
                </li>
              </ul>
              <h3 data-testid="prose-h3">Implementation details</h3>
              <p data-testid="prose-p-after-h3">
                The helper inspects blockers, groups by latest due date, and sorts descending.
              </p>
              {/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable code region must be keyboard reachable. */}
              <pre data-testid="prose-pre" tabIndex={0}>
                <code data-testid="prose-pre-code">{LONG_CODE}</code>
              </pre>
              <h4 data-testid="prose-h4">Remaining edge cases</h4>
              <ol data-testid="prose-ol">
                <li>Blockers without a due date sort ahead of dated blockers.</li>
                <li>Very large queues above 200 items should be profiled separately.</li>
              </ol>
              <CodeBlock language="ts" title="group.ts">
                {SHORT_SNIPPET}
              </CodeBlock>
              <h3 data-testid="prose-override-h3" className="host-override-heading">
                Host-styled heading
              </h3>
              <p data-testid="prose-override-p" className="host-override-p">
                Host-styled paragraph.
              </p>
            </article>
          );
        }}
      />
    </main>
  );
}

const meta = {
  title: "Site/Chat answer prose",
  component: AnswerProseFixture,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AnswerProseFixture>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Touch: Story = { args: { touch: true } };
