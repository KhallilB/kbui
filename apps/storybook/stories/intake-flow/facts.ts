import type { RuleId } from "./rules";

export const flowFacts = {
  RequestIntake: { async: false, gaps: {} },
} satisfies Record<string, { async: boolean; gaps: Partial<Record<RuleId, string>> }>;
