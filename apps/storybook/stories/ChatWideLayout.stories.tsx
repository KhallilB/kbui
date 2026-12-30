import { Chat, type ChatDetail } from "@kb.ui/chat";
import "@kb.ui/chat/styles.css";
import { Button } from "@kb.ui/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

interface WideTurn {
  readonly id: string;
  readonly role: "question" | "answer" | "other";
  readonly paragraphs: readonly string[];
  readonly triggerLabel?: string | undefined;
}

const LONG_STAGES = Array.from(
  { length: 10 },
  (_, i) =>
    `Stage ${i + 1}: draining workers finish the active checkpoint, flush durable state keyed by revision r12, and release remaining leases with a graceful-handoff code so peer hosts resume without duplicating writes or triggering stall alerts.`,
);

const WIDE_TURNS: readonly WideTurn[] = [
  {
    id: "q-1",
    role: "question",
    paragraphs: ["What changed in the worker pool retry policy for revision r12?"],
  },
  {
    id: "a-1",
    role: "answer",
    paragraphs: [
      "The pool keeps up to four concurrent jobs per host and bounds each queued item to three retry attempts with exponential backoff at 250ms, 1000ms, and 4000ms before moving failures to the dead-letter queue.",
      "Workers emit a heartbeat every five seconds so stalled leases expire within fifteen seconds without duplicating completed writes across healthy hosts.",
    ],
  },
  {
    id: "q-2",
    role: "question",
    paragraphs: [
      "Walk through every stage of graceful shutdown during a rolling deploy.",
      "Include checkpoint flushing, lease handoff, and startup checks.",
    ],
  },
  { id: "a-2", role: "answer", paragraphs: LONG_STAGES },
  {
    id: "o-1",
    role: "other",
    paragraphs: ["Review summary: 3 checks passed on revision r12."],
    triggerLabel: "Inspect evidence",
  },
  {
    id: "q-3",
    role: "question",
    paragraphs: ["Does the updated timeout budget affect scheduled batch exports?"],
  },
  {
    id: "a-3",
    role: "answer",
    paragraphs: [
      "Batch exports run on a dedicated queue class with a separate 60s timeout budget, so tightening the interactive pool to 8s leaves scheduled exports untouched.",
    ],
  },
];

const SHELL_STYLES = [
  ".kb-chat-wide-fixture{display:flex;flex-direction:column;height:100dvh;box-sizing:border-box;background:var(--kb-color-bg);color:var(--kb-color-fg);font-family:var(--kb-font-sans)}",
  ".kb-chat-wide-fixture>.kb-chat{flex:1 1 auto;min-height:0}",
  ".kb-chat-wide-fixture .kb-chat-turn p{margin:0}",
  ".kb-chat-wide-fixture .kb-chat-turn p+p{margin-top:var(--kb-space-3)}",
  ".kb-chat-wide-card{display:flex;align-items:center;justify-content:space-between;gap:var(--kb-space-4);padding:var(--kb-space-4);border:1px solid var(--kb-color-border);border-radius:var(--kb-radius-lg);background:var(--kb-material-surface-bg);font-size:var(--kb-text-small-size)}",
].join("\n");

function WideLayoutFixture({
  touch = false,
  initialDetailOpen = false,
}: {
  readonly touch?: boolean | undefined;
  readonly initialDetailOpen?: boolean | undefined;
}) {
  const [detailOpen, setDetailOpen] = useState(initialDetailOpen);
  const [draft, setDraft] = useState("");
  const detail: ChatDetail | null = detailOpen
    ? {
        title: "Evidence",
        backTo: "review",
        content: (
          <div>
            <p>Checks passed on revision r12 with zero dropped messages.</p>
            <p>Timeout budget: 15s to 8s for interactive jobs; 60s preserved for batch exports.</p>
          </div>
        ),
      }
    : null;

  return (
    <main className="kb-chat-wide-fixture">
      <style>{SHELL_STYLES}</style>
      <Chat
        touch={touch}
        items={WIDE_TURNS}
        getKey={(item) => item.id}
        getRole={(item) => item.role}
        detail={detail}
        onCloseDetail={() => setDetailOpen(false)}
        footer={
          <Chat.Composer value={draft} onValueChange={setDraft} onSend={() => setDraft("")} />
        }
        renderItem={(item) =>
          item.role === "other" ? (
            <div className="kb-chat-wide-card" data-testid={item.id}>
              <p>{item.paragraphs[0]}</p>
              {item.triggerLabel && (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-expanded={detailOpen}
                  onClick={() => setDetailOpen((open) => !open)}
                >
                  {item.triggerLabel}
                </Button>
              )}
            </div>
          ) : item.role === "question" && item.paragraphs.length > 1 ? (
            <>
              <p data-testid={item.id}>{item.paragraphs[0]}</p>
              <p data-testid={`${item.id}-meta`}>{item.paragraphs[1]}</p>
            </>
          ) : (
            <article
              data-testid={item.id}
              aria-label={item.role === "question" ? "You" : "Assistant"}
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

const meta = {
  title: "Site/Chat wide layout",
  component: WideLayoutFixture,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof WideLayoutFixture>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const WithEvidence: Story = { args: { initialDetailOpen: true } };
export const Touch: Story = { args: { touch: true } };
