import type { RuleId } from "./rules";

export type FlowFacts = {
  /** Commits settle asynchronously; enables `requires: "async"` rules. */
  async: boolean;
  /** Rules the recipe does not meet yet, with the reason. */
  gaps: Partial<Record<RuleId, string>>;
};

export const flowFacts = {
  ListDetail: { async: true, gaps: {} },
  Inbox: { async: true, gaps: {} },
} satisfies Record<string, FlowFacts>;
