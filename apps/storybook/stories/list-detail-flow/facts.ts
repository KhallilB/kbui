import type { RuleId } from "./rules";

export type FlowFacts = {
  /** Commits settle asynchronously; enables `requires: "async"` rules. */
  async: boolean;
  /** Exact expected failure messages for known gaps. */
  gaps: Partial<Record<RuleId, string>>;
};

export const flowFacts = {
  ListDetail: { async: true, gaps: {} },
  Inbox: { async: true, gaps: {} },
} satisfies Record<string, FlowFacts>;
