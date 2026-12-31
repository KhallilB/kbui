import {
  Button,
  Heading,
  Inline,
  PageHeader,
  Panel,
  RadioGroup,
  Stack,
  Text,
  Textarea,
} from "@kb.ui/react";
import { useLayoutEffect, useRef, useState } from "react";

const readings = [
  { name: "Bearing temperature", values: ["72 °C", "74 °C"], instrument: "Bearing sensor T4" },
  { name: "Pump vibration", values: ["3.2 mm/s", "3.4 mm/s"], instrument: "Pump sensor V2" },
] as const;
const outcomes = ["Mark reviewed", "Request a recheck"] as const;
type Reading = (typeof readings)[number];
type Revision = 1 | 2;
type Turn = { question: string; answered: boolean; focusOnAnswer?: boolean };
type ResolveReply = (focusOnAnswer: boolean) => void;
type ChoiceSave = "idle" | "pending" | "failed" | "acknowledged";

export function ReviewReading() {
  const [reading, setReading] = useState<Reading>(readings[0]);
  const [revision, setRevision] = useState<Revision>(1);
  const [removedSources, setRemovedSources] = useState<string[]>([]);
  const [replies, setReplies] = useState<ResolveReply[]>([]);
  const [savedChoices, setSavedChoices] = useState<Record<string, string>>({});
  const [save, setSave] = useState<((acknowledged: boolean) => void) | null>(null);
  const context = `${reading.name}-${revision}`;
  const sourceAvailable = !removedSources.includes(context);

  function resolveReply(index: number, button: HTMLButtonElement) {
    replies[index]?.(document.activeElement === button);
    setReplies((pending) => pending.filter((_, position) => index !== position));
  }

  function resolveSave(acknowledged: boolean) {
    save?.(acknowledged);
    setSave(null);
  }

  return (
    <Stack gap="lg">
      <PageHeader
        title="Review a reading"
        description="Ask about a synthetic maintenance reading and check the source. Choices stay in this preview session."
      />
      <Stack gap="sm">
        <Heading level={2} size="sm">
          Readings · Revision {revision}
        </Heading>
        <Inline gap="sm" role="group" aria-label="Select a reading">
          {readings.map((entry) => (
            <Button
              key={entry.name}
              aria-pressed={entry === reading}
              variant={entry === reading ? "primary" : "secondary"}
              onClick={() => {
                if (entry === reading) return;
                setSave(null);
                setReading(entry);
              }}
            >
              {entry.name}
            </Button>
          ))}
        </Inline>
      </Stack>
      <ReadingConversation
        key={context}
        reading={reading}
        revision={revision}
        sourceAvailable={sourceAvailable}
        savedChoice={savedChoices[context] ?? null}
        requestReply={(resolve) => setReplies((pending) => [...pending, resolve])}
        requestSave={(choice, resolve) =>
          setSave(() => (acknowledged: boolean) => {
            if (acknowledged) setSavedChoices((previous) => ({ ...previous, [context]: choice }));
            resolve(acknowledged);
          })
        }
      />
      <Panel tone="quiet">
        <Panel.Header>
          <Heading level={2} size="sm">
            Demo controls
          </Heading>
        </Panel.Header>
        <Panel.Body>
          <Stack gap="sm">
            <Text size="sm" tone="muted">
              Resolve replies and choose how the simulated save finishes.
            </Text>
            <Inline gap="sm">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSave(null);
                  setRevision(revision === 1 ? 2 : 1);
                }}
              >
                Switch to revision {revision === 1 ? 2 : 1}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!sourceAvailable}
                focusableWhenDisabled
                onClick={() => setRemovedSources((previous) => [...previous, context])}
              >
                Remove selected source
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!replies.length}
                focusableWhenDisabled
                onClick={(event) => resolveReply(replies.length - 1, event.currentTarget)}
              >
                Resolve latest reply
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!replies.length}
                focusableWhenDisabled
                onClick={(event) => resolveReply(0, event.currentTarget)}
              >
                Resolve earlier reply
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!save}
                onClick={() => resolveSave(false)}
              >
                Fail save
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!save}
                onClick={() => resolveSave(true)}
              >
                Acknowledge save
              </Button>
            </Inline>
          </Stack>
        </Panel.Body>
      </Panel>
    </Stack>
  );
}

function ReadingConversation({
  reading,
  revision,
  sourceAvailable,
  savedChoice,
  requestReply,
  requestSave,
}: {
  reading: Reading;
  revision: Revision;
  sourceAvailable: boolean;
  savedChoice: string | null;
  requestReply: (resolve: ResolveReply) => void;
  requestSave: (choice: string, resolve: (acknowledged: boolean) => void) => void;
}) {
  const value = reading.values[revision - 1];
  const [draft, setDraft] = useState<string | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [choice, setChoice] = useState(savedChoice);
  const [saveStatus, setSaveStatus] = useState<ChoiceSave>("idle");
  const ask = useRef<HTMLButtonElement>(null);
  const nextFocus = useRef<"ask" | "sent" | null>(null);
  const sentQuestion = useRef<HTMLElement>(null);
  const question = useRef<HTMLTextAreaElement>(null);
  const inspect = useRef<HTMLButtonElement>(null);
  const returningFromSource = useRef(false);
  const source = useRef<HTMLHeadingElement>(null);
  const saveFeedback = useRef<HTMLDivElement>(null);
  const editing = draft !== null;

  useLayoutEffect(() => {
    if (editing) question.current?.focus();
    if (nextFocus.current === "ask") ask.current?.focus();
    if (nextFocus.current === "sent") sentQuestion.current?.focus();
    nextFocus.current = null;
  }, [editing]);

  useLayoutEffect(() => {
    if (inspecting) {
      returningFromSource.current = true;
      source.current?.focus();
    } else if (returningFromSource.current) {
      returningFromSource.current = false;
      inspect.current?.focus();
    }
  }, [inspecting]);

  useLayoutEffect(() => {
    if (turn?.focusOnAnswer) inspect.current?.focus();
  }, [turn]);

  function sendQuestion() {
    const text = draft?.trim();
    if (!text) return;
    const sent = { question: text, answered: false };
    setTurn(sent);
    setDraft(null);
    nextFocus.current = "sent";
    requestReply((focusOnAnswer) => {
      setTurn((current) =>
        current === sent ? { ...sent, answered: true, focusOnAnswer } : current,
      );
    });
  }

  useLayoutEffect(() => {
    if (saveStatus === "acknowledged" || saveStatus === "failed") saveFeedback.current?.focus();
  }, [saveStatus]);

  function saveChoice() {
    if (!choice || saveStatus === "pending") return;
    setSaveStatus("pending");
    requestSave(choice, (acknowledged) => {
      setSaveStatus(acknowledged ? "acknowledged" : "failed");
    });
  }

  return (
    <Panel>
      <Panel.Header>
        <Heading level={2} size="md">
          {reading.name} · Revision {revision}
        </Heading>
      </Panel.Header>
      <Panel.Body>
        <div hidden={inspecting}>
          <Stack gap="md">
            <Inline gap="sm">
              <Button
                ref={ask}
                size="sm"
                variant="secondary"
                disabled={editing}
                onClick={() => setDraft(`What does the ${reading.name.toLowerCase()} show?`)}
              >
                Ask about this reading
              </Button>
            </Inline>
            {editing && (
              <Stack
                as="form"
                gap="sm"
                onSubmit={(event) => {
                  event.preventDefault();
                  sendQuestion();
                }}
              >
                <Textarea
                  ref={question}
                  label="Question"
                  description={`This demo receives your question and ${reading.name} · Revision ${revision}. Everything stays on this page.`}
                  rows={2}
                  value={draft}
                  onValueChange={setDraft}
                />
                <Inline gap="sm">
                  <Button type="submit" size="sm" disabled={!draft.trim()}>
                    Send question
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setDraft(null);
                      nextFocus.current = "ask";
                    }}
                  >
                    Cancel question
                  </Button>
                </Inline>
              </Stack>
            )}
            {turn && (
              <Stack gap="sm">
                <article ref={sentQuestion} aria-label="Question sent" tabIndex={-1}>
                  <Text>{turn.question}</Text>
                </article>
                {turn.answered ? (
                  <article aria-label="Reply" aria-live="polite">
                    <Stack gap="sm" align="start">
                      <Text>
                        {reading.name} was {value} in the revision {revision} test run.
                      </Text>
                      <Button
                        ref={inspect}
                        size="sm"
                        variant="secondary"
                        onClick={() => setInspecting(true)}
                      >
                        Inspect {reading.name.toLowerCase()}
                      </Button>
                    </Stack>
                  </article>
                ) : (
                  <Inline gap="sm">
                    <Text role="status" size="sm" tone="muted">
                      Waiting for a reply…
                    </Text>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setTurn(null);
                        (question.current ?? ask.current)?.focus();
                      }}
                    >
                      Cancel reply
                    </Button>
                  </Inline>
                )}
              </Stack>
            )}
            <Panel collapsible tone="quiet">
              <Panel.Header>
                <Panel.Toggle>Review choice</Panel.Toggle>
              </Panel.Header>
              <Panel.Body>
                <Stack gap="sm" align="start">
                  <RadioGroup
                    label="Review outcome"
                    value={choice}
                    onValueChange={setChoice}
                    disabled={saveStatus === "pending"}
                  >
                    {outcomes.map((option) => (
                      <RadioGroup.Item key={option} value={option}>
                        {option}
                      </RadioGroup.Item>
                    ))}
                  </RadioGroup>
                  <Button
                    size="sm"
                    disabled={!choice || saveStatus === "pending"}
                    focusableWhenDisabled={saveStatus === "pending"}
                    onClick={saveChoice}
                  >
                    Save choice
                  </Button>
                </Stack>
              </Panel.Body>
            </Panel>
          </Stack>
        </div>
        {inspecting && (
          <Stack gap="sm" align="start">
            <Heading ref={source} level={3} tabIndex={-1}>
              {sourceAvailable ? `${reading.name} source` : "Source unavailable"}
            </Heading>
            {sourceAvailable ? (
              <>
                <Text>{value}</Text>
                <Text size="sm" tone="muted">
                  {reading.instrument} · Revision {revision} maintenance log
                </Text>
              </>
            ) : (
              <Text>This reading is no longer in the source log.</Text>
            )}
            <Button size="sm" variant="secondary" onClick={() => setInspecting(false)}>
              Back to conversation
            </Button>
          </Stack>
        )}
        <div ref={saveFeedback} role="status" tabIndex={-1}>
          {saveStatus === "pending" && <Text size="sm">Waiting for save acknowledgement…</Text>}
          {saveStatus === "failed" && <Text size="sm">Choice was not saved. Try again.</Text>}
          {savedChoice && (
            <Text size="sm">
              <strong>Saved for this session</strong> · {savedChoice}
            </Text>
          )}
        </div>
      </Panel.Body>
    </Panel>
  );
}
