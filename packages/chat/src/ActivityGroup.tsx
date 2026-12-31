import type { Outcome } from "@kb.ui/chat-core";
import * as React from "react";
import { useChatContext } from "./Root";

export type ActivityPhase = "running" | "done" | "stopped";
export interface ActivityStep {
  readonly id?: string | undefined;
  readonly label: string;
  readonly outcome: Outcome;
}
export interface ActivityGroupProps {
  readonly className?: string | undefined;
  readonly steps: readonly ActivityStep[];
  readonly phase?: ActivityPhase | undefined;
  readonly summary?: string | undefined;
  readonly totalSteps?: number | undefined;
  readonly nothingChanged?: boolean | undefined;
  readonly label?: string | undefined;
  readonly open?: boolean | undefined;
  readonly defaultOpen?: boolean | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
}

const GLYPHS: Record<Outcome, string> = {
  passed: "M4.6 8.3 7 10.6l4.5-5",
  failed: "m5.4 5.4 5.2 5.2m0-5.2-5.2 5.2",
  running: "M8 4.6V8l2.2 1.4",
  unknown: "M6.4 6.4a1.7 1.7 0 1 1 2.3 1.7c-.5.2-.7.5-.7 1M8 11.2v.1",
};
const WORDS: Record<Outcome, string> = {
  passed: "Done",
  failed: "Failed",
  running: "Running",
  unknown: "No result",
};

function currentStepLabel(steps: readonly ActivityStep[], fallback?: string): string {
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i]?.outcome === "running") return steps[i]?.label ?? fallback ?? "Working";
  }
  return steps[steps.length - 1]?.label ?? fallback ?? "Working";
}

function formatSummary(p: ActivityGroupProps, phase: ActivityPhase, done: number, failed: number) {
  let base: string;
  if (phase === "stopped") {
    const count =
      p.totalSteps !== undefined
        ? `${done} of ${p.totalSteps}`
        : `${done} ${done === 1 ? "step" : "steps"}`;
    base = `Stopped after ${count}.${p.nothingChanged === true ? " Nothing was changed." : ""}`;
  } else {
    base = p.summary ?? `${p.steps.length} ${p.steps.length === 1 ? "step" : "steps"}`;
  }
  return failed > 0 ? `${base}${base.endsWith(".") ? " " : ", "}${failed} failed` : base;
}

export function ActivityGroup(p: ActivityGroupProps) {
  const phase: ActivityPhase =
    p.phase ?? (p.steps.some((s) => s.outcome === "running") ? "running" : "done");
  const running = phase === "running";
  const [opened, setOpened] = React.useState(p.defaultOpen ?? false);
  const bodyId = React.useId();
  const chat = useChatContext();
  const ref = React.useRef({ phase, seq: 0 });
  const stepKeys = p.steps.map((s, i) => s.id ?? `${i}-${s.label}`);
  const seenRef = React.useRef<{ mounted: boolean; known: Set<string>; arrived: Set<string> }>({
    mounted: false,
    known: new Set(),
    arrived: new Set(),
  });
  const newlyArriving = new Set<string>();
  if (seenRef.current.mounted && running) {
    for (const k of stepKeys) {
      if (!seenRef.current.known.has(k)) newlyArriving.add(k);
    }
  }

  React.useLayoutEffect(() => {
    const state = seenRef.current;
    state.mounted = true;
    for (const k of newlyArriving) state.arrived.add(k);
    const current = new Set(stepKeys);
    for (const k of state.arrived) {
      if (!current.has(k)) state.arrived.delete(k);
    }
    state.known = current;
  });

  React.useEffect(() => {
    const prev = ref.current.phase;
    ref.current.phase = phase;
    if (prev === "running" && phase === "stopped") {
      const msg = p.nothingChanged === true ? "Stopped. Nothing was changed." : "Stopped.";
      chat?.announce(msg, `activity-stop:${bodyId}:${++ref.current.seq}`);
    }
  }, [phase, p.nothingChanged, bodyId, chat]);

  const isOpen = running || (p.open ?? opened);
  let failed = 0;
  let done = 0;
  let passed = 0;
  for (const s of p.steps) {
    if (s.outcome === "failed") {
      failed += 1;
      done += 1;
    } else if (s.outcome === "passed") {
      passed += 1;
      done += 1;
    }
  }
  const outcome: Outcome = running
    ? "running"
    : failed > 0
      ? "failed"
      : passed > 0
        ? "passed"
        : "unknown";
  const toggle = () => {
    if (running) return;
    const next = !(p.open ?? opened);
    if (p.open === undefined) setOpened(next);
    p.onOpenChange?.(next);
  };

  return (
    <div
      className={p.className ? `kb-chat-activity ${p.className}` : "kb-chat-activity"}
      data-phase={running ? "live" : phase}
      data-open={isOpen}
      data-outcome={outcome}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={bodyId}
        disabled={running}
        onClick={toggle}
      >
        <svg className="kb-chat-icon" viewBox="0 0 16 16" aria-hidden="true">
          <path d="m6 4 4 4-4 4" />
        </svg>
        <span>
          {running ? (
            <span className="kb-chat-now">{currentStepLabel(p.steps, p.summary)}</span>
          ) : (
            formatSummary(p, phase, done, failed)
          )}
        </span>
      </button>
      <div id={bodyId} className="kb-chat-fold" data-open={isOpen} inert={!isOpen}>
        <div className="kb-chat-fold-clip">
          <ol aria-label={p.label ?? "Activity steps"}>
            {p.steps.map((s, i) => {
              const key = stepKeys[i] as string;
              const fresh = s.outcome === "passed" || s.outcome === "failed" ? "fresh" : "unknown";
              const arriving = seenRef.current.arrived.has(key) || newlyArriving.has(key);
              return (
                <li
                  key={key}
                  data-outcome={s.outcome}
                  data-arriving={arriving ? "true" : undefined}
                >
                  <span
                    className="kb-chat-mark"
                    data-outcome={s.outcome}
                    data-freshness={fresh}
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d={GLYPHS[s.outcome]} />
                    </svg>
                  </span>
                  <span>{s.label}</span>
                  {s.outcome === "failed" ? (
                    <span className="kb-chat-step-status">Failed</span>
                  ) : (
                    <span className="kb-chat-sr">, {WORDS[s.outcome]}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
